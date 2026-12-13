import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Ban,
  BatteryCharging,
  Bell,
  BellOff,
  Bluetooth,
  Briefcase,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Contact,
  Copy,
  Download,
  Flag,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  Laptop,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  MoreVertical,
  Newspaper,
  Palette,
  Pause,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Settings,
  Share2,
  Star,
  SwitchCamera,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Client,
  CustomerChatPeer,
  GgCallMode,
  GgCallSession,
  GgChatMessage,
  GgChatThread,
  GgConnectionRecord,
  GgFeedPost,
  GgNotification,
  GgStory,
  MediaResourceType,
  Product,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  deriveDefaultGgHandle,
  formatDateDDMMYYYY,
  formatGgHandle,
  resizeImageFileToDataUrl,
} from '../utils/calculations';
import {
  getOptimizedMediaUrl,
  isVideoUrl,
  uploadMediaToCloudinary,
  uploadVoiceNoteToCloudinary,
} from '../utils/cloudinary';
import {
  extractCoreSubscriberDigits,
  formatPeerLastSeen,
  isPeerCurrentlyOnline,
  normalizeContactDigitsKey,
} from '../utils/ggPresence';
import {
  getDemoFriendsPreviewForProfile,
  getDemoPostForProfile,
  getDemoProfileById,
  isDemoEntityId,
} from '../utils/ggDemoPool';
import { buildGgChatThreadId } from '../utils/firestoreService';
import {
  closeGgIncomingCallNotification,
  closeGgIncomingMessageNotification,
  getGgNotificationPermission,
  initGgAudioUnlock,
  isGgAudioUnlocked,
  isGgSoundsMuted,
  isGgWindowInBackground,
  playGgIncomingMessageSound,
  playGgMessageTapSound,
  playGgOutgoingMessageSound,
  requestGgNotificationPermission,
  setGgSoundsMuted,
  showGgIncomingMessageNotification,
  startGgIncomingRingtone,
  startGgOutgoingRingtone,
  stopGgIncomingRingtone,
  stopGgOutgoingRingtone,
  unlockGgAudio,
} from '../utils/ggRingtone';
import {
  formatCallFailureMessage,
  getNetworkAwareVideoConstraints,
  requestUserMediaStream,
} from '../utils/mediaPermissions';
import {
  fetchGrantedNativeContactsSilent,
  isAndroidNativeBridgeAvailable,
  isBatteryOptimizationIgnored,
  isNativeBluetoothAvailable,
  type NativeAudioRouteMode,
  registerNativeBackHandler,
  requestIgnoreBatteryOptimization,
  requestNativeContacts,
  resetNativeAudioRoute,
  setNativeActiveCallContinuity,
  setNativeAudioRouteMode,
  setNativeProximitySensorEnabled,
  subscribeNativeAudioRouteState,
  subscribeProximitySensorState,
} from '../utils/nativeAndroidBridge';
import {
  CustomerAvatar,
  GgVerifiedBlueTick,
  ProfilePhotoLightbox,
} from './CustomerAvatar';
import { GgChatHead, GgFloatingChatHead } from './GgChatHead';
import { GgFeedSection, GgFeedSubTab } from './GgFeedSection';
import { GgToolsProfileHub } from './GgToolsProfileHub';
import { GgPhoneAuthFlow } from './GgPhoneAuthFlow';
import {
  GgAppThemePreset,
  GgChatThemePreset,
  GgCustomerProfileScreen,
  GgFeaturePanelKey,
  GgFeaturePanelModal,
  GgMessageUserPrefs,
  GgOverflowMenu,
  GgOverflowMenuAction,
  GgQrCardModal,
  GgSettingsScreen,
  GgSettingsSectionId,
  GgStarredMessageItem,
  readGgUserPrefs,
  writeGgUserPrefs,
} from './GgMessageSettingsAndProfile';

const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
  ],
  iceCandidatePoolSize: 4,
};

type GgBottomTab = 'chats' | 'calls' | 'feed' | 'tools';
type GgInboxSubView = 'main' | 'new-chat' | 'settings' | 'profile';

type GgMsgSubLayer =
  | 'base'
  | 'tab'
  | 'new-chat'
  | 'settings'
  | 'profile'
  | 'inbox-modal'
  | 'chat'
  | 'chat-modal'
  | 'lightbox'
  | 'incoming-ring'
  | 'call';

interface GgMsgHistoryState {
  ggType: 'gg-message-sub';
  layer: GgMsgSubLayer;
  sidebarTab: 'chats' | 'directory';
  inboxSubView?: GgInboxSubView;
  bottomTab?: GgBottomTab;
  chatFilter?: 'all' | 'unread';
  threadId: string | null;
  peer: CustomerChatPeer | null;
}

function shapeSdpForAdaptiveBandwidth(sdp: string, mode: GgCallMode): string {
  if (!sdp) return sdp;
  const lineBreak = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(/\r?\n/);

  let opusPt = '';
  for (const line of lines) {
    const match = line.match(/^a=rtpmap:(\d+)\s+opus\//i);
    if (match) {
      opusPt = match[1];
      break;
    }
  }

  const out: string[] = [];
  let section: 'none' | 'audio' | 'video' = 'none';
  let sawAudioBandwidth = false;
  let sawVideoBandwidth = false;
  let injectedAudioFmtp = false;

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];

    if (line.startsWith('m=audio ')) {
      section = 'audio';
      sawAudioBandwidth = false;
    } else if (line.startsWith('m=video ')) {
      section = 'video';
      sawVideoBandwidth = false;
    } else if (line.startsWith('m=')) {
      section = 'none';
    }

    if (line.startsWith('b=AS:')) {
      if (section === 'audio') sawAudioBandwidth = true;
      if (section === 'video') sawVideoBandwidth = true;
    }

    if (opusPt && line.startsWith(`a=fmtp:${opusPt} `)) {
      injectedAudioFmtp = true;
      const params = [
        ['minptime', '10'],
        ['useinbandfec', '1'],
        ['usedtx', '1'],
        ['maxaveragebitrate', '48000'],
      ];
      for (const [key, val] of params) {
        if (!new RegExp(`\\b${key}=`, 'i').test(line)) {
          line = `${line};${key}=${val}`;
        }
      }
    } else if (
      mode === 'video' &&
      section === 'video' &&
      line.startsWith('a=fmtp:') &&
      !line.includes('apt=')
    ) {
      if (!/x-google-min-bitrate=/i.test(line)) {
        line = `${line};x-google-min-bitrate=64`;
      }
      if (!/x-google-start-bitrate=/i.test(line)) {
        line = `${line};x-google-start-bitrate=600`;
      }
      if (!/x-google-max-bitrate=/i.test(line)) {
        line = `${line};x-google-max-bitrate=2500`;
      }
    }

    out.push(line);

    if (line.startsWith('c=IN ')) {
      const nextLine = lines[i + 1] || '';
      if (section === 'audio' && !sawAudioBandwidth && !nextLine.startsWith('b=AS:')) {
        out.push('b=AS:64');
        sawAudioBandwidth = true;
      } else if (
        mode === 'video' &&
        section === 'video' &&
        !sawVideoBandwidth &&
        !nextLine.startsWith('b=AS:')
      ) {
        out.push('b=AS:2500');
        sawVideoBandwidth = true;
      }
    }

    if (opusPt && !injectedAudioFmtp && line.startsWith(`a=rtpmap:${opusPt} `)) {
      out.push(`a=fmtp:${opusPt} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=48000`);
      injectedAudioFmtp = true;
    }
  }

  return out.join(lineBreak);
}

interface GgMessageViewProps {
  loggedInCustomer: Client | null;
  isRestoringSession?: boolean;
  incomingCalls?: GgCallSession[];
  autoAcceptCallId?: string | null;
  onConsumeAutoAcceptCall?: () => void;
  initialOpenThreadId?: string | null;
  onConsumeOpenThread?: () => void;
  onBackToShop: () => void;
  onRequestSignIn: () => void;
  onPhoneAuthSuccess?: (client: Client) => void;
  onGoogleSignIn?: () => Promise<void> | void;
  standaloneMode?: boolean;
  storefrontUrl?: string;
  allProducts?: Product[];
  onOpenStoreProduct?: (product: Product) => void;
  onOpenProfile?: () => void;
  onClientUpdated?: (updated: Client) => void;
  onSignOut?: () => void;
}

function dataUrlToFile(dataUrl: string, fileName: string): File {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mime });
}

function formatChatTimestamp(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const datePart = formatDateDDMMYYYY(dt);
  const timePart = dt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

function formatChatListTimestamp(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (dayDiff === 0) {
    return dt
      .toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
      .toLowerCase();
  }
  if (dayDiff === 1) return 'Yesterday';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yy = String(dt.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isDemoThreadId(threadId?: string | null): boolean {
  return Boolean(threadId && threadId.startsWith('demo-'));
}

function getPeerFromThread(
  thread: GgChatThread,
  myId: string,
  directoryById: Map<string, CustomerChatPeer>
): CustomerChatPeer {
  const isParticipantA = thread.participantAId === myId;
  const peerId = isParticipantA ? thread.participantBId : thread.participantAId;
  const fromDir = directoryById.get(peerId);
  return {
    ...(fromDir || {}),
    id: peerId,
    name:
      fromDir?.name ||
      (isParticipantA ? thread.participantBName : thread.participantAName) ||
      'Customer',
    profilePhotoDataUrl:
      fromDir?.profilePhotoDataUrl ||
      (isParticipantA ? thread.participantBAvatar : thread.participantAAvatar),
  };
}

interface ExtractedPhoneEntry {
  name?: string;
  phone: string;
}

interface SavedPhoneContactEntry {
  name?: string;
  phone: string;
  normalizedKey: string;
}

function parseVCardOrCsvContacts(rawText: string): ExtractedPhoneEntry[] {
  const entries: ExtractedPhoneEntry[] = [];
  const text = String(rawText || '');
  if (!text.trim()) return entries;

  if (/BEGIN:VCARD/i.test(text)) {
    const cards = text.split(/BEGIN:VCARD/i);
    for (const card of cards) {
      if (!card.trim()) continue;
      let contactName = '';
      const fnMatch = card.match(/^FN(?:;[^:]*)?:(.*)$/im);
      if (fnMatch && fnMatch[1]) {
        contactName = fnMatch[1].trim();
      } else {
        const nMatch = card.match(/^N(?:;[^:]*)?:([^;\r\n]*);?([^;\r\n]*)/im);
        if (nMatch) {
          contactName = [nMatch[2], nMatch[1]]
            .map((s) => (s || '').trim())
            .filter(Boolean)
            .join(' ');
        }
      }
      const telMatches = card.matchAll(/^TEL(?:;[^:]*)?:(.*)$/gim);
      for (const m of telMatches) {
        const phoneVal = (m[1] || '').trim();
        if (phoneVal.replace(/\D/g, '').length >= 7) {
          entries.push({ name: contactName || undefined, phone: phoneVal });
        }
      }
    }
    return entries;
  }

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const phoneMatches = trimmed.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
    if (phoneMatches.length === 0) continue;
    const firstPhone = phoneMatches[0];
    const namePart = trimmed
      .replace(firstPhone, '')
      .replace(/[,;:\t|]+/g, ' ')
      .trim();
    for (const ph of phoneMatches) {
      if (ph.replace(/\D/g, '').length >= 7) {
        entries.push({
          name: namePart && !/^\d+$/.test(namePart) ? namePart : undefined,
          phone: ph,
        });
      }
    }
  }
  return entries;
}

const GG_VOICE_PLAY_EVENT = 'gg-voice-note-play';

interface GgVoiceMessageBubbleProps {
  messageId: string;
  url: string;
  durationSec?: number;
  isMine: boolean;
}

const GgVoiceMessageBubble: React.FC<GgVoiceMessageBubbleProps> = ({
  messageId,
  url,
  durationSec = 0,
  isMine,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(durationSec > 0 ? durationSec : 0);

  useEffect(() => {
    const onOtherPlay = (evt: Event) => {
      const custom = evt as CustomEvent<string>;
      if (custom.detail !== messageId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setPlaying(false);
      }
    };
    window.addEventListener(GG_VOICE_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(GG_VOICE_PLAY_EVENT, onOtherPlay);
  }, [messageId]);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    void unlockGgAudio();
    if (el.paused) {
      window.dispatchEvent(new CustomEvent(GG_VOICE_PLAY_EVENT, { detail: messageId }));
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const effectiveDuration =
    mediaDuration > 0 && Number.isFinite(mediaDuration)
      ? mediaDuration
      : durationSec > 0
        ? durationSec
        : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="px-3 pt-2.5 pb-1 flex items-center gap-2.5 min-w-[215px] sm:min-w-[245px]"
    >
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setMediaDuration(dur);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
      />
      <button
        type="button"
        onClick={(e) => void togglePlay(e)}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs ${
          isMine
            ? 'bg-[#0F4C5C] text-white hover:bg-[#0c3e4b]'
            : 'bg-[#CCFBF1] text-[#0F4C5C] hover:bg-[#99F6E4]'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <input
          type="range"
          min={0}
          max={effectiveDuration > 0 ? effectiveDuration : 1}
          step={0.1}
          value={Math.min(currentTime, effectiveDuration > 0 ? effectiveDuration : 1)}
          onChange={(e) => {
            e.stopPropagation();
            const val = Number(e.target.value);
            if (audioRef.current && Number.isFinite(val)) {
              audioRef.current.currentTime = val;
              setCurrentTime(val);
            }
          }}
          aria-label="Seek voice message"
          className="w-full h-1.5 accent-[#0F4C5C] cursor-pointer"
        />
        <div className="flex items-center justify-between text-[10px] font-mono-num text-[#54656f]">
          <span className="inline-flex items-center gap-1">
            <Mic className="w-3 h-3 text-[#0F4C5C]" />
            <span>Voice</span>
          </span>
          <span>
            {playing || currentTime > 0
              ? formatDurationClock(currentTime)
              : formatDurationClock(effectiveDuration)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const GgMessageView: React.FC<GgMessageViewProps> = ({
  loggedInCustomer,
  isRestoringSession = false,
  incomingCalls = [],
  autoAcceptCallId = null,
  onConsumeAutoAcceptCall,
  initialOpenThreadId = null,
  onConsumeOpenThread,
  onBackToShop,
  onRequestSignIn,
  onPhoneAuthSuccess,
  onGoogleSignIn,
  standaloneMode = false,
  storefrontUrl = 'https://glamourgalleria.top',
  allProducts = [],
  onOpenStoreProduct,
  onOpenProfile,
  onClientUpdated,
  onSignOut,
}) => {
  const [phoneAuthOpen, setPhoneAuthOpen] = useState(false);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [batteryOptIgnored, setBatteryOptIgnored] = useState<boolean>(() =>
    !isAndroidNativeBridgeAvailable() ? true : isBatteryOptimizationIgnored()
  );
  const [batteryBannerDismissed, setBatteryBannerDismissed] = useState(false);
  const [batterySetupModalOpen, setBatterySetupModalOpen] = useState(false);
  const [callQualityLabel, setCallQualityLabel] = useState<
    '64kbps+' | 'Balanced' | 'Full HD'
  >('Balanced');
  const [isProximityNear, setIsProximityNear] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'directory'>('chats');
  const [bottomTab, setBottomTab] = useState<GgBottomTab>('chats');
  const [inboxSubView, setInboxSubView] = useState<GgInboxSubView>('main');
  const [chatFilter, setChatFilter] = useState<'all' | 'unread'>('all');
  const [overflowMenuOpen, setOverflowMenuOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrModalTab, setQrModalTab] = useState<'my-code' | 'scan-code'>('my-code');
  const [featurePanelKey, setFeaturePanelKey] =
    useState<GgFeaturePanelKey>(null);
  const [userPrefs, setUserPrefs] = useState<GgMessageUserPrefs>(() =>
    readGgUserPrefs(loggedInCustomer?.id)
  );
  const [starredMessages, setStarredMessages] = useState<
    GgStarredMessageItem[]
  >([]);
  const [callHistory, setCallHistory] = useState<GgCallSession[]>([]);
  const [knownPeersMap, setKnownPeersMap] = useState<
    Record<string, CustomerChatPeer>
  >({});

  // Social Feed & 24h Stories (contact-scoped)
  const [feedStories, setFeedStories] = useState<GgStory[]>([]);
  const [feedPosts, setFeedPosts] = useState<GgFeedPost[]>([]);
  const [ggNotifications, setGgNotifications] = useState<GgNotification[]>([]);
  const [feedSubTab, setFeedSubTab] = useState<GgFeedSubTab>('feed');
  const [inspectedPeer, setInspectedPeer] = useState<CustomerChatPeer | null>(null);
  const [inspectedPeerFriends, setInspectedPeerFriends] = useState<CustomerChatPeer[]>([]);
  const [inspectedPeerAuthorPosts, setInspectedPeerAuthorPosts] = useState<GgFeedPost[]>([]);
  const [inspectedPeerFriendsLoading, setInspectedPeerFriendsLoading] = useState(false);
  const visitedPeerFriendsCacheRef = useRef<Map<string, CustomerChatPeer[]>>(new Map());
  const visitedPeerPostsCacheRef = useRef<Map<string, GgFeedPost[]>>(new Map());
  const [confirmRemoveInspectedConnId, setConfirmRemoveInspectedConnId] = useState<string | null>(null);
  const [confirmBlockInspectedPeer, setConfirmBlockInspectedPeer] = useState(false);
  const [blockingBusyPeerId, setBlockingBusyPeerId] = useState<string | null>(null);
  const [feedOverlayOpen, setFeedOverlayOpen] = useState(false);
  const [feedOverlaysCloseSignal, setFeedOverlaysCloseSignal] = useState(0);
  const [profileAddStoryNonce, setProfileAddStoryNonce] = useState(0);
  const [lastFeedSeenAt, setLastFeedSeenAt] = useState<string>('');
  const [demoModeEnabled, setDemoModeEnabled] = useState<boolean>(
    () => api.getCachedDemoModeConfig().demoEnabled
  );
  const [demoStories, setDemoStories] = useState<GgStory[]>([]);
  const [demoFeedPosts, setDemoFeedPosts] = useState<GgFeedPost[]>([]);
  const [demoFeedAuthors, setDemoFeedAuthors] = useState<
    Record<string, CustomerChatPeer>
  >({});
  const [demoFeedCursor, setDemoFeedCursor] = useState(0);
  const [hasMoreDemoFeed, setHasMoreDemoFeed] = useState(false);
  const [loadingMoreDemoFeed, setLoadingMoreDemoFeed] = useState(false);
  const [demoSuggestedPeers, setDemoSuggestedPeers] = useState<
    CustomerChatPeer[]
  >([]);
  const [demoPendingFriendIds, setDemoPendingFriendIds] = useState<Set<string>>(
    () => new Set()
  );
  void allProducts;
  void onOpenStoreProduct;

  // Active Chat Header Menu & Action Modals
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [chatMenuMoreOpen, setChatMenuMoreOpen] = useState(false);
  const [contactProfileOpen, setContactProfileOpen] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [chatMediaDrawerOpen, setChatMediaDrawerOpen] = useState(false);
  const [chatThemeModalOpen, setChatThemeModalOpen] = useState(false);
  const [chatThemeUploading, setChatThemeUploading] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [chatToast, setChatToast] = useState('');

  const [threads, setThreads] = useState<GgChatThread[]>([]);
  const [demoThreads, setDemoThreads] = useState<GgChatThread[]>([]);
  const [demoMessagesByThread, setDemoMessagesByThread] = useState<
    Record<string, GgChatMessage[]>
  >({});
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [directoryPeers, setDirectoryPeers] = useState<CustomerChatPeer[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [exactPhoneSearchStatus, setExactPhoneSearchStatus] = useState<
    'idle' | 'searching' | 'found' | 'not_found'
  >('idle');
  const [exactPhoneMatchPeer, setExactPhoneMatchPeer] =
    useState<CustomerChatPeer | null>(null);
  const [remoteFeedSearchPeers, setRemoteFeedSearchPeers] = useState<
    CustomerChatPeer[]
  >([]);
  const [remoteFeedSearchLoading, setRemoteFeedSearchLoading] = useState(false);
  const [floatingChatHeads, setFloatingChatHeads] = useState<
    GgFloatingChatHead[]
  >([]);
  const [connections, setConnections] = useState<GgConnectionRecord[]>([]);
  const [connectionBusyPeerId, setConnectionBusyPeerId] = useState<string | null>(
    null
  );
  const [searchText, setSearchText] = useState('');

  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activePeerOverride, setActivePeerOverride] =
    useState<CustomerChatPeer | null>(null);
  const [messages, setMessages] = useState<GgChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Media upload state (Cloudinary only)
  const [uploadingMediaType, setUploadingMediaType] =
    useState<MediaResourceType | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [cameraDraftMedia, setCameraDraftMedia] = useState<{
    file: File;
    type: MediaResourceType;
    name: string;
  } | null>(null);
  const [cameraSendingPeerId, setCameraSendingPeerId] = useState<string | null>(
    null
  );
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type: MediaResourceType;
  } | null>(null);
  const [profilePhotoLightbox, setProfilePhotoLightbox] = useState<{
    photoDataUrl?: string;
    name: string;
    subtitle?: string;
  } | null>(null);

  const [syncedContacts, setSyncedContacts] = useState<CustomerChatPeer[]>([]);
  const [deviceContacts, setDeviceContacts] = useState<SavedPhoneContactEntry[]>([]);
  const [realtimeDirectoryPeers, setRealtimeDirectoryPeers] = useState<CustomerChatPeer[]>([]);
  const [liveActivePeerPatch, setLiveActivePeerPatch] = useState<CustomerChatPeer | null>(null);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [contactSyncNotice, setContactSyncNotice] = useState('');
  const [contactSyncError, setContactSyncError] = useState('');
  const [showContactFallback, setShowContactFallback] = useState(false);
  const [manualPhonesInput, setManualPhonesInput] = useState('');

  // Voice recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const [sendingVoiceNote, setSendingVoiceNote] = useState(false);

  const [chatError, setChatError] = useState('');
  const [callError, setCallError] = useState('');
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() =>
    isGgAudioUnlocked()
  );
  const [soundsMuted, setSoundsMuted] = useState<boolean>(() =>
    isGgSoundsMuted()
  );
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getGgNotificationPermission());

  // WebRTC Active Call State (audio calls default to Earpiece/Bluetooth; video calls default to Loudspeaker/Bluetooth)
  const [activeCall, setActiveCall] = useState<GgCallSession | null>(null);
  const [callPhase, setCallPhase] = useState<
    'idle' | 'starting' | 'ringing_outgoing' | 'connecting' | 'connected'
  >('idle');
  const [isCallReconnecting, setIsCallReconnecting] = useState(false);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [audioRouteMode, setAudioRouteMode] =
    useState<NativeAudioRouteMode>('earpiece');
  const [bluetoothAvailable, setBluetoothAvailable] = useState<boolean>(() =>
    isNativeBluetoothAvailable()
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [callElapsedSec, setCallElapsedSec] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);
  const [typingNowMs, setTypingNowMs] = useState<number>(() => Date.now());
  const typingLastSentAtRef = useRef<number>(0);
  const typingClearTimerRef = useRef<number | null>(null);
  const typingActiveTargetRef = useRef<{ threadId: string; userId: string } | null>(
    null
  );
  const audioRouteModeRef = useRef<NativeAudioRouteMode>(audioRouteMode);
  audioRouteModeRef.current = audioRouteMode;
  const isLoudspeaker = audioRouteMode === 'speaker';
  const audioRouteNote: 'Loudspeaker' | 'Earpiece' | 'Bluetooth' =
    audioRouteMode === 'bluetooth'
      ? 'Bluetooth'
      : audioRouteMode === 'speaker'
        ? 'Loudspeaker'
        : 'Earpiece';

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const chatThemeInputRef = useRef<HTMLInputElement | null>(null);
  const cameraQuickInputRef = useRef<HTMLInputElement | null>(null);
  const contactFileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const threadsInitializedRef = useRef(false);
  const prevThreadsUnreadRef = useRef<Map<string, number>>(new Map());
  const activeMessagesInitializedRef = useRef(false);
  const seenActiveMessageIdsRef = useRef<Set<string>>(new Set());
  const lastCallAttemptRef = useRef<{ mode: GgCallMode; peer: CustomerChatPeer } | null>(null);
  const handledDeepLinkRef = useRef(false);
  const pendingDirectChatPeerIdRef = useRef<string | null>(null);
  const demoMessagesByThreadRef = useRef<Record<string, GgChatMessage[]>>({});
  demoMessagesByThreadRef.current = demoMessagesByThread;

  // Voice Note MediaRecorder Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceMicStreamRef = useRef<MediaStream | null>(null);
  const voiceRecordTimerRef = useRef<number | null>(null);
  const voiceRecordStartMsRef = useRef<number>(0);
  const voiceCanceledRef = useRef<boolean>(false);

  // WebRTC Refs
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingLocalIceRef = useRef<RTCIceCandidate[]>([]);
  const processedRemoteIceKeysRef = useRef<Set<string>>(new Set());
  const processedOfferSdpRef = useRef<string>('');
  const processedAnswerSdpRef = useRef<string>('');
  const processingRemoteSdpRef = useRef<boolean>(false);
  const activeCallGenerationRef = useRef<number>(0);
  const isCallStartingOrAcceptingRef = useRef<boolean>(false);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectRetryTimerRef = useRef<number | null>(null);
  const reconnectAttemptCountRef = useRef<number>(0);
  const onlineRecoveryUnsubRef = useRef<(() => void) | null>(null);
  const callSessionUnsubRef = useRef<(() => void) | null>(null);
  const remoteIceUnsubRef = useRef<(() => void) | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const activeCallRef = useRef<GgCallSession | null>(null);
  const callPhaseRef = useRef(callPhase);
  const callRoleRef = useRef<'caller' | 'callee' | null>(null);
  const callConnectedAtMsRef = useRef<number | null>(null);
  const adaptiveStatsTimerRef = useRef<number | null>(null);
  const adaptiveStatsPrevRef = useRef<{
    packetsSent: number;
    packetsLost: number;
  } | null>(null);
  const silentContactsSyncedForRef = useRef<string>('');
  const loggedCallIdsRef = useRef<Set<string>>(new Set());
  const autoAcceptedIdsRef = useRef<Set<string>>(new Set());

  const searchTextRef = useRef(searchText);
  searchTextRef.current = searchText;
  activeCallRef.current = activeCall;
  callPhaseRef.current = callPhase;

  const myId = loggedInCustomer?.id || '';

  useEffect(() => {
    if (!isAndroidNativeBridgeAvailable()) {
      setBatteryOptIgnored(true);
      setBatterySetupModalOpen(false);
      return undefined;
    }
    const refreshBatteryOpt = () => {
      const ignored = isBatteryOptimizationIgnored();
      setBatteryOptIgnored(ignored);
      if (ignored) {
        setBatterySetupModalOpen(false);
      }
    };
    refreshBatteryOpt();
    window.addEventListener('focus', refreshBatteryOpt);
    document.addEventListener('visibilitychange', refreshBatteryOpt);
    return () => {
      window.removeEventListener('focus', refreshBatteryOpt);
      document.removeEventListener('visibilitychange', refreshBatteryOpt);
    };
  }, []);

  // Show one-time first-install Battery Optimization prompt for reliable background calls & notifications
  useEffect(() => {
    if (!myId || !isAndroidNativeBridgeAvailable() || batteryOptIgnored) {
      return undefined;
    }
    try {
      if (window.localStorage.getItem('gg_battery_setup_prompted_v1') === '1') {
        return undefined;
      }
    } catch {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      if (isBatteryOptimizationIgnored()) return;
      try {
        window.localStorage.setItem('gg_battery_setup_prompted_v1', '1');
      } catch {
        // ignore storage restrictions
      }
      setBatterySetupModalOpen(true);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [myId, batteryOptIgnored]);

  // Live Bluetooth & audio route updates from Android AudioManager
  useEffect(() => {
    if (!isAndroidNativeBridgeAvailable()) return undefined;
    setBluetoothAvailable(isNativeBluetoothAvailable());
    return subscribeNativeAudioRouteState(({ bluetoothAvailable: btAvail, route }) => {
      setBluetoothAvailable(btAvail);
      if (callPhaseRef.current === 'idle') return;
      if (!btAvail && audioRouteModeRef.current === 'bluetooth') {
        const fallbackMode: NativeAudioRouteMode =
          activeCallRef.current?.mode === 'video' ? 'speaker' : 'earpiece';
        audioRouteModeRef.current = fallbackMode;
        setAudioRouteMode(fallbackMode);
        setNativeAudioRouteMode(fallbackMode);
      } else if (route === 'bluetooth' && btAvail) {
        audioRouteModeRef.current = 'bluetooth';
        setAudioRouteMode('bluetooth');
      }
    });
  }, []);

  useEffect(() => {
    initGgAudioUnlock();
    const checkUnlock = () => setAudioUnlocked(isGgAudioUnlocked());
    window.addEventListener('pointerdown', checkUnlock, { passive: true });
    return () => window.removeEventListener('pointerdown', checkUnlock);
  }, []);

  const handleToggleSoundsMuted = useCallback(() => {
    const nextMuted = !soundsMuted;
    setGgSoundsMuted(nextMuted);
    setSoundsMuted(nextMuted);
    if (!nextMuted) {
      void unlockGgAudio().then((ok) => {
        setAudioUnlocked(ok);
        if (ok) {
          playGgMessageTapSound();
        }
      });
    }
  }, [soundsMuted]);

  const directoryById = useMemo(() => {
    const map = new Map<string, CustomerChatPeer>();
    for (const p of Object.values(knownPeersMap)) {
      map.set(p.id, p);
    }
    for (const p of syncedContacts) {
      map.set(p.id, { ...(map.get(p.id) || {}), ...p });
    }
    for (const p of directoryPeers) {
      const existing = map.get(p.id);
      map.set(p.id, {
        ...p,
        savedContactName: existing?.savedContactName || p.savedContactName,
      });
    }
    for (const p of realtimeDirectoryPeers) {
      const existing = map.get(p.id);
      map.set(p.id, {
        ...(existing || {}),
        ...p,
        savedContactName: existing?.savedContactName || p.savedContactName,
      });
    }
    if (liveActivePeerPatch?.id) {
      const existing = map.get(liveActivePeerPatch.id);
      map.set(liveActivePeerPatch.id, {
        ...(existing || {}),
        ...liveActivePeerPatch,
        savedContactName:
          existing?.savedContactName || liveActivePeerPatch.savedContactName,
      });
    }
    return map;
  }, [
    knownPeersMap,
    syncedContacts,
    directoryPeers,
    realtimeDirectoryPeers,
    liveActivePeerPatch,
  ]);

  const connectionsByPeerId = useMemo(() => {
    const map = new Map<string, GgConnectionRecord>();
    if (!myId) return map;
    for (const conn of connections) {
      const peerId =
        conn.requesterId === myId ? conn.receiverId : conn.requesterId;
      if (peerId && !map.has(peerId)) {
        map.set(peerId, conn);
      }
    }
    return map;
  }, [connections, myId]);

  const incomingConnectionRequests = useMemo(() => {
    if (!myId) return [];
    return connections.filter(
      (c) => c.receiverId === myId && c.status === 'pending'
    );
  }, [connections, myId]);

  const connectedPeers = useMemo<CustomerChatPeer[]>(() => {
    if (!myId) return [];
    const seen = new Set<string>();
    const list: CustomerChatPeer[] = [];
    for (const conn of connections) {
      if (conn.status !== 'accepted') continue;
      const isReq = conn.requesterId === myId;
      const peerId = isReq ? conn.receiverId : conn.requesterId;
      if (!peerId || seen.has(peerId)) continue;
      seen.add(peerId);
      const cached = directoryById.get(peerId);
      list.push({
        ...(cached || {}),
        id: peerId,
        name:
          cached?.name ||
          (isReq ? conn.receiverName : conn.requesterName) ||
          'Customer',
        profilePhotoDataUrl:
          cached?.profilePhotoDataUrl ||
          (isReq ? conn.receiverAvatar : conn.requesterAvatar),
      });
    }
    return list;
  }, [connections, myId, directoryById]);

  const acceptedFriendIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of connectedPeers) {
      if (p.id) set.add(p.id);
    }
    return set;
  }, [connectedPeers]);

  const myBlockedIdsSet = useMemo(() => {
    const set = new Set<string>();
    for (const id of userPrefs.blockedPeerIds || []) {
      if (id) set.add(id);
    }
    for (const id of loggedInCustomer?.blockedUserIds || []) {
      if (id) set.add(id);
    }
    for (const id of loggedInCustomer?.ggBlockedPeerIds || []) {
      if (id) set.add(id);
    }
    return set;
  }, [
    userPrefs.blockedPeerIds,
    loggedInCustomer?.blockedUserIds,
    loggedInCustomer?.ggBlockedPeerIds,
  ]);

  const twoWayBlockedIdSet = useMemo(() => {
    const set = new Set<string>(myBlockedIdsSet);
    if (myId) {
      for (const peer of directoryById.values()) {
        if (peer.id && peer.blockedUserIds?.includes(myId)) {
          set.add(peer.id);
        }
      }
    }
    return set;
  }, [myBlockedIdsSet, directoryById, myId]);

  const twoWayBlockedIdsList = useMemo(
    () => Array.from(myBlockedIdsSet),
    [myBlockedIdsSet]
  );

  const savedContactPeerIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of syncedContacts) {
      if (p.id && p.isSavedContact !== false) set.add(p.id);
    }
    for (const p of realtimeDirectoryPeers) {
      if (p.id && p.isSavedContact) set.add(p.id);
    }
    for (const p of directoryPeers) {
      if (p.id && p.isSavedContact) set.add(p.id);
    }
    return set;
  }, [syncedContacts, realtimeDirectoryPeers, directoryPeers]);

  const isMatchedSavedPhoneContact = useCallback(
    (peer: CustomerChatPeer | null | undefined): boolean => {
      if (!peer?.id) return false;
      return Boolean(peer.isSavedContact) || savedContactPeerIds.has(peer.id);
    },
    [savedContactPeerIds]
  );

  const sanitizePeerForInspect = useCallback(
    (peer: CustomerChatPeer): CustomerChatPeer => {
      const saved =
        Boolean(peer.isSavedContact) || savedContactPeerIds.has(peer.id);
      if (saved) {
        return { ...peer, isSavedContact: true };
      }
      return {
        ...peer,
        fullPhone: undefined,
        normalizedPhone: undefined,
        phoneTail: undefined,
        isSavedContact: false,
      };
    },
    [savedContactPeerIds]
  );

  const canViewPeerProfileInfo = useCallback(
    (peer: CustomerChatPeer | null | undefined): boolean => {
      if (!peer) return false;
      if (peer.profileLocked && !acceptedFriendIds.has(peer.id)) return false;
      const vis = peer.infoVisibility || 'everyone';
      if (vis === 'only_me') return false;
      if (vis === 'friends') return acceptedFriendIds.has(peer.id);
      return true;
    },
    [acceptedFriendIds]
  );

  const allThreads = useMemo<GgChatThread[]>(() => {
    const merged = demoModeEnabled ? [...threads, ...demoThreads] : [...threads];
    return merged.sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }, [threads, demoThreads, demoModeEnabled]);

  const blockedPeersForModal = useMemo<CustomerChatPeer[]>(() => {
    return twoWayBlockedIdsList.map((id) => {
      const cached = directoryById.get(id);
      if (cached) return sanitizePeerForInspect(cached);
      const fromThread = allThreads.find(
        (t) => t.participantAId === id || t.participantBId === id
      );
      if (fromThread) {
        return sanitizePeerForInspect(
          getPeerFromThread(fromThread, myId, directoryById)
        );
      }
      return { id, name: 'Blocked User' };
    });
  }, [twoWayBlockedIdsList, directoryById, allThreads, myId, sanitizePeerForInspect]);

  const activeThread = useMemo(
    () => allThreads.find((t) => t.id === activeThreadId) || null,
    [allThreads, activeThreadId]
  );

  const activePeer = useMemo<CustomerChatPeer | null>(() => {
    const basePeer =
      activeThread && myId
        ? getPeerFromThread(activeThread, myId, directoryById)
        : activePeerOverride
          ? {
              ...activePeerOverride,
              ...(directoryById.get(activePeerOverride.id) || {}),
              savedContactName:
                activePeerOverride.savedContactName ||
                directoryById.get(activePeerOverride.id)?.savedContactName,
            }
          : null;
    if (!basePeer) return null;
    if (liveActivePeerPatch && liveActivePeerPatch.id === basePeer.id) {
      return sanitizePeerForInspect({
        ...basePeer,
        ...liveActivePeerPatch,
        savedContactName:
          basePeer.savedContactName || liveActivePeerPatch.savedContactName,
      });
    }
    return sanitizePeerForInspect(basePeer);
  }, [activeThread, activePeerOverride, myId, directoryById, liveActivePeerPatch, sanitizePeerForInspect]);

  const activeIncomingRing = useMemo(() => {
    if (activeCall || callPhase !== 'idle') return null;
    return (
      incomingCalls.find(
        (c) =>
          c.status === 'ringing' &&
          !dismissedCallIds.includes(c.id) &&
          !twoWayBlockedIdSet.has(c.callerId)
      ) || null
    );
  }, [incomingCalls, activeCall, callPhase, dismissedCallIds, twoWayBlockedIdSet]);

  const connectedPeersRef = useRef(connectedPeers);
  connectedPeersRef.current = connectedPeers;
  const acceptedFriendIdsRef = useRef(acceptedFriendIds);
  acceptedFriendIdsRef.current = acceptedFriendIds;
  const loggedInCustomerRef = useRef(loggedInCustomer);
  loggedInCustomerRef.current = loggedInCustomer;

  useEffect(() => {
    const targetId = inspectedPeer?.id ? String(inspectedPeer.id).trim() : '';
    if (!targetId) {
      setInspectedPeerFriends([]);
      setInspectedPeerAuthorPosts([]);
      setInspectedPeerFriendsLoading(false);
      setConfirmBlockInspectedPeer(false);
      return undefined;
    }

    setConfirmBlockInspectedPeer(false);

    if (isDemoEntityId(targetId)) {
      if (!demoModeEnabled) {
        setInspectedPeerFriends([]);
        setInspectedPeerAuthorPosts([]);
        setInspectedPeerFriendsLoading(false);
        return undefined;
      }
      const demoFriends = getDemoFriendsPreviewForProfile(targetId, 8);
      const demoPost = getDemoPostForProfile(targetId);
      setInspectedPeerFriends(demoFriends);
      setInspectedPeerAuthorPosts(demoPost ? [demoPost] : []);
      setInspectedPeerFriendsLoading(false);
      return undefined;
    }

    if (targetId === myId) {
      setInspectedPeerFriends(connectedPeersRef.current);
      setInspectedPeerAuthorPosts([]);
      setInspectedPeerFriendsLoading(false);
      return undefined;
    }

    let cancelled = false;
    const cachedFriends = visitedPeerFriendsCacheRef.current.get(targetId);
    const cachedPosts = visitedPeerPostsCacheRef.current.get(targetId);
    if (cachedFriends) {
      setInspectedPeerFriends(cachedFriends);
      setInspectedPeerFriendsLoading(false);
    } else {
      setInspectedPeerFriends([]);
      setInspectedPeerFriendsLoading(true);
    }
    setInspectedPeerAuthorPosts(cachedPosts || []);

    void Promise.all([
      api.fetchAcceptedFriendsForPeer(targetId, demoModeEnabled).catch(() => [] as CustomerChatPeer[]),
      api.fetchGgFeedPostsByAuthor(targetId, 12).catch(() => [] as GgFeedPost[]),
    ])
      .then(([friends, authorPosts]) => {
        if (cancelled) return;
        const mergedFriends = [...friends];
        const me = loggedInCustomerRef.current;
        if (
          me &&
          acceptedFriendIdsRef.current.has(targetId) &&
          !mergedFriends.some((f) => f.id === me.id)
        ) {
          mergedFriends.push({
            id: me.id,
            name: me.name || 'You',
            profilePhotoDataUrl: me.profilePhotoDataUrl,
            kycVerified: Boolean(me.kycVerified && me.kycEmail),
          });
          mergedFriends.sort((a, b) => a.name.localeCompare(b.name));
        }
        visitedPeerFriendsCacheRef.current.set(targetId, mergedFriends);
        visitedPeerPostsCacheRef.current.set(targetId, authorPosts);
        setInspectedPeerFriends(mergedFriends);
        setInspectedPeerAuthorPosts(authorPosts);
      })
      .finally(() => {
        if (!cancelled) setInspectedPeerFriendsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inspectedPeer?.id, demoModeEnabled, myId]);

  // Audible incoming call ringtone coordination
  useEffect(() => {
    if (activeIncomingRing) {
      startGgIncomingRingtone(activeIncomingRing.id);
      return () => {
        stopGgIncomingRingtone(activeIncomingRing.id);
      };
    }
    return undefined;
  }, [activeIncomingRing]);

  // Audible outgoing ringback tone while waiting for callee answer
  useEffect(() => {
    if (callPhase === 'ringing_outgoing' && activeCall?.id) {
      startGgOutgoingRingtone(activeCall.id);
      return () => {
        stopGgOutgoingRingtone(activeCall.id);
      };
    }
    stopGgOutgoingRingtone();
    return undefined;
  }, [callPhase, activeCall?.id]);

  // Open specific chat thread when launched from a message notification
  useEffect(() => {
    if (!initialOpenThreadId || !loggedInCustomer) return;
    const matched = threads.find((t) => t.id === initialOpenThreadId);
    setInboxSubView('main');
    setBottomTab('chats');
    setActiveThreadId(initialOpenThreadId);
    if (matched) {
      setActivePeerOverride(
        getPeerFromThread(matched, loggedInCustomer.id, directoryById)
      );
    }
    closeGgIncomingMessageNotification(initialOpenThreadId);
    onConsumeOpenThread?.();
  }, [
    initialOpenThreadId,
    loggedInCustomer,
    threads,
    directoryById,
    onConsumeOpenThread,
  ]);

  const parsedPhoneSearch = useMemo(
    () => api.parseExactGgPhoneQuery(searchText),
    [searchText]
  );

  const loadDirectory = useCallback(
    async (queryText = '') => {
      if (!myId) return;
      const trimmed = String(queryText || '').trim();
      const parsed = api.parseExactGgPhoneQuery(trimmed);
      setDirectoryLoading(true);
      try {
        if (deviceContacts.length > 0) {
          const matched = await api.matchGgMessageContactsByPhones(
            myId,
            deviceContacts.map((c) => ({ name: c.name, phone: c.phone }))
          );
          if (matched.length > 0) {
            setSyncedContacts(matched);
            setKnownPeersMap((prev) => {
              const next = { ...prev };
              for (const p of matched) {
                next[p.id] = p;
              }
              return next;
            });
          }
        }
        if (parsed.isCompletePhone) {
          setExactPhoneSearchStatus('searching');
          const match = await api.findExactGgPeerByPhone(myId, trimmed);
          if (searchTextRef.current.trim() === trimmed) {
            setExactPhoneMatchPeer(match);
            setExactPhoneSearchStatus(match ? 'found' : 'not_found');
            if (match) {
              setKnownPeersMap((prev) => ({
                ...prev,
                [match.id]: { ...(prev[match.id] || {}), ...match },
              }));
            }
          }
        } else {
          setExactPhoneMatchPeer(null);
          setExactPhoneSearchStatus('idle');
        }
      } catch (err) {
        setChatError(
          formatApiError(err, 'Could not refresh contacts right now.')
        );
      } finally {
        setDirectoryLoading(false);
      }
    },
    [myId, deviceContacts]
  );

  // Reload strictly per-user preferences whenever logged-in user changes
  useEffect(() => {
    setUserPrefs(readGgUserPrefs(myId || undefined));
  }, [myId]);

  useEffect(() => {
    if (!chatToast) return;
    const timer = window.setTimeout(() => setChatToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [chatToast]);

  // Persist & clear unread Feed badge when user views the Feed tab
  useEffect(() => {
    if (!myId || typeof window === 'undefined') {
      setLastFeedSeenAt('');
      return;
    }
    try {
      const saved = window.localStorage.getItem(`gg_feed_last_seen_${myId}`) || '';
      setLastFeedSeenAt(saved);
    } catch {
      setLastFeedSeenAt('');
    }
  }, [myId]);

  useEffect(() => {
    if (!myId || bottomTab !== 'feed') return;
    const nowIso = new Date().toISOString();
    setLastFeedSeenAt(nowIso);
    try {
      window.localStorage.setItem(`gg_feed_last_seen_${myId}`, nowIso);
    } catch {
      // ignore storage quota errors
    }
  }, [myId, bottomTab, feedPosts.length, feedStories.length]);

  // Keep presence relative labels ("Active now" vs "Last seen ...") accurate over time
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 25_000);
    return () => window.clearInterval(timer);
  }, []);

  // Track signed-in user real-time presence (foreground, heartbeat, pause/background, sign-out)
  useEffect(() => {
    if (!myId) return undefined;

    const markOnline = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void api.updateClientPresence(myId, true);
    };
    const markOffline = () => {
      void api.updateClientPresence(myId, false);
    };

    markOnline();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        markOnline();
      } else {
        markOffline();
      }
    };

    window.addEventListener('focus', markOnline);
    window.addEventListener('pageshow', markOnline);
    window.addEventListener('online', markOnline);
    window.addEventListener('pagehide', markOffline);
    window.addEventListener('beforeunload', markOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        markOnline();
      }
    }, 35_000);

    let appStateHandle: PluginListenerHandle | null = null;
    let cancelled = false;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          markOnline();
        } else {
          markOffline();
        }
      })
        .then((handle) => {
          if (cancelled) {
            void handle.remove();
          } else {
            appStateHandle = handle;
          }
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatId);
      window.removeEventListener('focus', markOnline);
      window.removeEventListener('pageshow', markOnline);
      window.removeEventListener('online', markOnline);
      window.removeEventListener('pagehide', markOffline);
      window.removeEventListener('beforeunload', markOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (appStateHandle) {
        void appStateHandle.remove().catch(() => undefined);
      }
      markOffline();
    };
  }, [myId]);

  const knownConversationPeerIds = useMemo(() => {
    const ids = new Set<string>();
    if (activePeerOverride?.id && activePeerOverride.id !== myId) {
      ids.add(activePeerOverride.id);
    }
    for (const t of threads) {
      const pid = t.participantAId === myId ? t.participantBId : t.participantAId;
      if (pid && pid !== myId) ids.add(pid);
    }
    for (const c of connections) {
      const pid = c.requesterId === myId ? c.receiverId : c.requesterId;
      if (pid && pid !== myId) ids.add(pid);
    }
    for (const ch of callHistory) {
      const pid = ch.callerId === myId ? ch.calleeId : ch.callerId;
      if (pid && pid !== myId) ids.add(pid);
    }
    return Array.from(ids);
  }, [activePeerOverride?.id, threads, connections, callHistory, myId]);

  const savedPhoneEntriesForSub = useMemo(() => {
    const list: Array<{ name?: string; phone: string }> = [];
    for (const c of deviceContacts) {
      if (c.phone) list.push({ name: c.name, phone: c.phone });
    }
    for (const p of syncedContacts) {
      const pPhone = p.normalizedPhone || p.fullPhone || '';
      if (pPhone) list.push({ name: p.savedContactName || p.name, phone: pPhone });
    }
    return list;
  }, [deviceContacts, syncedContacts]);

  // Real-time private Firestore contact & presence listener (auto-discovers saved contacts + online status, never exposes unsaved public users)
  useEffect(() => {
    if (!myId) {
      setRealtimeDirectoryPeers([]);
      setDirectoryPeers([]);
      return undefined;
    }
    const unsub = api.subscribeGgPrivatePeers({
      excludeClientId: myId,
      knownPeerIds: knownConversationPeerIds,
      savedContacts: savedPhoneEntriesForSub,
      onPeers: (peers) => {
        setRealtimeDirectoryPeers(peers);
        setDirectoryPeers(peers);
        setDirectoryLoading(false);
        if (peers.length > 0) {
          setKnownPeersMap((prev) => {
            const next = { ...prev };
            for (const p of peers) {
              next[p.id] = {
                ...(next[p.id] || {}),
                ...p,
                savedContactName: next[p.id]?.savedContactName || p.savedContactName,
              };
            }
            return next;
          });
        }
      },
      onError: () => undefined,
    });
    return () => unsub();
  }, [myId, knownConversationPeerIds, savedPhoneEntriesForSub]);

  // Real-time single-peer listener for currently open chat screen header & profile
  const activePeerIdForSub = activePeer?.id || '';
  useEffect(() => {
    if (!myId || !activePeerIdForSub || isDemoEntityId(activePeerIdForSub)) {
      setLiveActivePeerPatch(null);
      return undefined;
    }
    const unsub = api.subscribeGgPeerPresence(activePeerIdForSub, (peerDoc) => {
      setLiveActivePeerPatch(peerDoc);
    });
    return () => unsub();
  }, [myId, activePeerIdForSub]);

  // Load initial customer directory, device contacts & synced phone contacts once signed in
  useEffect(() => {
    if (!myId) {
      setDirectoryPeers([]);
      setRealtimeDirectoryPeers([]);
      setKnownPeersMap({});
      setSyncedContacts([]);
      setDeviceContacts([]);
      setExactPhoneMatchPeer(null);
      setExactPhoneSearchStatus('idle');
      setLiveActivePeerPatch(null);
      setThreads([]);
      setDemoThreads([]);
      setDemoMessagesByThread({});
      setConnections([]);
      setCallHistory([]);
      setStarredMessages([]);
      setActiveThreadId(null);
      setActivePeerOverride(null);
      setInboxSubView('main');
      setBottomTab('chats');
      return;
    }
    try {
      const rawStars = window.localStorage.getItem(`gg_starred_messages_${myId}`);
      setStarredMessages(
        rawStars ? (JSON.parse(rawStars) as GgStarredMessageItem[]) : []
      );
    } catch {
      setStarredMessages([]);
    }
    try {
      const rawSynced = window.localStorage.getItem(`gg_synced_contacts_${myId}`);
      setSyncedContacts(
        rawSynced ? (JSON.parse(rawSynced) as CustomerChatPeer[]) : []
      );
    } catch {
      setSyncedContacts([]);
    }
    try {
      const rawDeviceContacts = window.localStorage.getItem(
        `gg_device_contacts_${myId}`
      );
      setDeviceContacts(
        rawDeviceContacts
          ? (JSON.parse(rawDeviceContacts) as SavedPhoneContactEntry[])
          : []
      );
    } catch {
      setDeviceContacts([]);
    }
    try {
      const rawDemoThreads = window.localStorage.getItem(`gg_demo_threads_${myId}`);
      setDemoThreads(
        rawDemoThreads ? (JSON.parse(rawDemoThreads) as GgChatThread[]) : []
      );
    } catch {
      setDemoThreads([]);
    }
    try {
      const rawDemoMsgs = window.localStorage.getItem(`gg_demo_messages_${myId}`);
      setDemoMessagesByThread(
        rawDemoMsgs
          ? (JSON.parse(rawDemoMsgs) as Record<string, GgChatMessage[]>)
          : {}
      );
    } catch {
      setDemoMessagesByThread({});
    }
  }, [myId]);

  // Debounced exact normalized phone number lookup (no partial public user browsing)
  useEffect(() => {
    if (!myId) {
      setExactPhoneMatchPeer(null);
      setExactPhoneSearchStatus('idle');
      return undefined;
    }
    const trimmed = searchText.trim();
    if (!trimmed || !parsedPhoneSearch.isCompletePhone) {
      setExactPhoneMatchPeer(null);
      setExactPhoneSearchStatus('idle');
      return undefined;
    }

    let cancelled = false;
    setExactPhoneSearchStatus('searching');
    const timer = window.setTimeout(() => {
      void api
        .findExactGgPeerByPhone(myId, trimmed)
        .then((match) => {
          if (cancelled) return;
          const visibleMatch =
            match && !twoWayBlockedIdSet.has(match.id) ? match : null;
          setExactPhoneMatchPeer(visibleMatch);
          setExactPhoneSearchStatus(visibleMatch ? 'found' : 'not_found');
          if (visibleMatch) {
            setKnownPeersMap((prev) => ({
              ...prev,
              [visibleMatch.id]: {
                ...(prev[visibleMatch.id] || {}),
                ...visibleMatch,
              },
            }));
          }
        })
        .catch(() => {
          if (cancelled) return;
          setExactPhoneMatchPeer(null);
          setExactPhoneSearchStatus('not_found');
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [myId, searchText, parsedPhoneSearch.isCompletePhone]);

  // Debounced @handle.gg, name, and Indian demo profile search for Feed search & recommendations
  useEffect(() => {
    const trimmed = searchText.trim();
    if (!myId || trimmed.length < 2) {
      setRemoteFeedSearchPeers([]);
      setRemoteFeedSearchLoading(false);
      return undefined;
    }

    let cancelled = false;
    setRemoteFeedSearchLoading(true);
    const timer = window.setTimeout(() => {
      const demoMatches = demoModeEnabled
        ? api.searchDemoProfiles(trimmed, {
            limit: 12,
            excludeIds: twoWayBlockedIdSet,
            demoEnabled: true,
          })
        : [];

      void api
        .searchGgCustomersByHandleOrName(myId, trimmed, 12)
        .then((realMatches) => {
          if (cancelled) return;
          const seen = new Set<string>();
          const combined: CustomerChatPeer[] = [];
          for (const p of [...realMatches, ...demoMatches]) {
            if (!p?.id || p.id === myId || twoWayBlockedIdSet.has(p.id) || seen.has(p.id)) {
              continue;
            }
            seen.add(p.id);
            combined.push(sanitizePeerForInspect(p));
          }
          setRemoteFeedSearchPeers(combined);
          setRemoteFeedSearchLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setRemoteFeedSearchPeers(
            demoMatches.map((p) => sanitizePeerForInspect(p))
          );
          setRemoteFeedSearchLoading(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [myId, searchText, demoModeEnabled, twoWayBlockedIdSet, sanitizePeerForInspect]);

  // Real-time customer connections subscription
  useEffect(() => {
    if (!myId) return;
    const unsub = api.subscribeGgConnections(
      myId,
      (nextConns) => setConnections(nextConns),
      (err) => {
        setChatError(formatApiError(err, 'Could not sync connection requests.'));
      }
    );
    return () => unsub();
  }, [myId]);

  // Real-time Feed / Friend Request / Post interaction notifications
  useEffect(() => {
    if (!myId) {
      setGgNotifications([]);
      return undefined;
    }
    const unsub = api.subscribeGgNotifications(
      myId,
      (list) => setGgNotifications(list),
      () => undefined
    );
    return () => unsub();
  }, [myId]);

  // Real-time call history subscription for Calls tab & Events panel
  useEffect(() => {
    if (!myId) return;
    const unsub = api.subscribeGgCallHistory(
      myId,
      (nextCalls) => setCallHistory(nextCalls),
      () => undefined
    );
    return () => unsub();
  }, [myId]);

  // Real-time conversations subscription (plays incoming chime when unread grows on background threads)
  useEffect(() => {
    if (!myId) {
      threadsInitializedRef.current = false;
      prevThreadsUnreadRef.current.clear();
      return undefined;
    }
    threadsInitializedRef.current = false;
    prevThreadsUnreadRef.current.clear();
    setThreadsLoading(true);
    const unsub = api.subscribeGgChatThreads(
      myId,
      (nextThreads) => {
        if (!threadsInitializedRef.current) {
          for (const t of nextThreads) {
            prevThreadsUnreadRef.current.set(
              t.id,
              Math.max(0, Number(t.unreadCountByUser?.[myId]) || 0)
            );
          }
          threadsInitializedRef.current = true;
        } else {
          let hasNewBackgroundIncoming = false;
          for (const t of nextThreads) {
            const nextUnread = Math.max(
              0,
              Number(t.unreadCountByUser?.[myId]) || 0
            );
            const prevUnread = prevThreadsUnreadRef.current.get(t.id) ?? 0;
            const peerIdForThread =
              t.participantAId === myId ? t.participantBId : t.participantAId;
            const peerMutedOrBlocked =
              userPrefs.mutedPeerIds.includes(peerIdForThread) ||
              twoWayBlockedIdSet.has(peerIdForThread);
            if (
              !peerMutedOrBlocked &&
              nextUnread > prevUnread &&
              t.lastSenderId !== myId
            ) {
              const awayFromThread =
                t.id !== activeThreadIdRef.current ||
                bottomTabRef.current !== 'chats' ||
                Boolean(inspectedPeerRef.current) ||
                Boolean(featurePanelKeyRef.current);
              const inBg = isGgWindowInBackground();
              const senderName =
                t.participantAId === myId
                  ? t.participantBName || 'Customer'
                  : t.participantAName || 'Customer';
              const senderAvatar =
                t.participantAId === myId
                  ? t.participantBAvatar
                  : t.participantAAvatar;
              const knownSender = directoryByIdRef.current.get(peerIdForThread);
              const chatHeadPeer: CustomerChatPeer = knownSender
                ? sanitizePeerForInspect(knownSender)
                : {
                    id: peerIdForThread,
                    name: senderName,
                    profilePhotoDataUrl: senderAvatar,
                  };

              if (awayFromThread) {
                hasNewBackgroundIncoming = true;
                setFloatingChatHeads((prev) => {
                  const nextHead: GgFloatingChatHead = {
                    threadId: t.id,
                    peer: chatHeadPeer,
                    senderName: chatHeadPeer.savedContactName || chatHeadPeer.name || senderName,
                    senderAvatar: chatHeadPeer.profilePhotoDataUrl || senderAvatar,
                    previewText: t.lastMessageText || 'New message',
                    unreadCount: Math.max(1, nextUnread),
                    updatedAtMs: Date.now(),
                    kycVerified: chatHeadPeer.kycVerified,
                  };
                  const filtered = prev.filter((h) => h.threadId !== t.id);
                  return [nextHead, ...filtered].slice(0, 3);
                });
              }
              if (awayFromThread || inBg) {
                showGgIncomingMessageNotification(
                  {
                    threadId: t.id,
                    senderName,
                    senderAvatar,
                    previewText: t.lastMessageText || 'New message',
                    peerId: peerIdForThread,
                    connectionId: t.connectionId,
                  },
                  () => {
                    setFloatingChatHeads((prev) =>
                      prev.filter((h) => h.threadId !== t.id)
                    );
                    setInboxSubView('main');
                    setBottomTab('chats');
                    setActiveThreadId(t.id);
                    setActivePeerOverride(chatHeadPeer);
                  }
                );
              }
            }
            prevThreadsUnreadRef.current.set(t.id, nextUnread);
          }
          if (hasNewBackgroundIncoming) {
            playGgIncomingMessageSound();
          }
        }
        // Clear any floating Chat Heads whose thread now has 0 unread messages
        const unreadMap = new Map<string, number>();
        for (const t of nextThreads) {
          unreadMap.set(t.id, Math.max(0, Number(t.unreadCountByUser?.[myId]) || 0));
        }
        setFloatingChatHeads((prev) =>
          prev
            .filter((h) => {
              const unread = unreadMap.get(h.threadId);
              return unread === undefined || unread > 0;
            })
            .map((h) => {
              const unread = unreadMap.get(h.threadId);
              return unread !== undefined ? { ...h, unreadCount: unread } : h;
            })
        );
        setThreads(nextThreads);
        setThreadsLoading(false);
      },
      (err) => {
        setThreadsLoading(false);
        setChatError(formatApiError(err, 'Could not sync messages.'));
      }
    );
    return () => unsub();
  }, [myId, userPrefs.mutedPeerIds, twoWayBlockedIdSet, sanitizePeerForInspect]);

  // Real-time messages subscription for selected thread (plays chime on new incoming message)
  useEffect(() => {
    activeMessagesInitializedRef.current = false;
    seenActiveMessageIdsRef.current = new Set();

    if (!activeThreadId || !myId) {
      setMessages([]);
      return;
    }
    if (isDemoThreadId(activeThreadId)) {
      const localList = demoMessagesByThreadRef.current[activeThreadId] || [];
      setMessages(localList);
      setMessagesLoading(false);
      return;
    }
    setMessagesLoading(true);
    const unsub = api.subscribeGgChatMessages(
      activeThreadId,
      (nextMessages) => {
        if (!activeMessagesInitializedRef.current) {
          for (const m of nextMessages) {
            seenActiveMessageIdsRef.current.add(m.id);
          }
          activeMessagesInitializedRef.current = true;
        } else {
          let incomingArrived = false;
          for (const m of nextMessages) {
            if (!seenActiveMessageIdsRef.current.has(m.id)) {
              seenActiveMessageIdsRef.current.add(m.id);
              const senderSilenced =
                userPrefs.mutedPeerIds.includes(m.senderId) ||
                twoWayBlockedIdSet.has(m.senderId);
              if (!senderSilenced && m.senderId !== myId && m.type !== 'call') {
                incomingArrived = true;
              }
            }
          }
          if (incomingArrived) {
            playGgIncomingMessageSound();
          }
        }
        setMessages(nextMessages);
        setMessagesLoading(false);
      },
      (err) => {
        setMessagesLoading(false);
        setChatError(formatApiError(err, 'Could not load conversation messages.'));
      }
    );
    void api.markGgChatThreadRead(activeThreadId, myId);
    closeGgIncomingMessageNotification(activeThreadId);
    return () => unsub();
  }, [activeThreadId, myId, userPrefs.mutedPeerIds, twoWayBlockedIdSet]);

  useEffect(() => {
    if (!activeThreadId || !isDemoThreadId(activeThreadId)) return;
    setMessages(demoMessagesByThread[activeThreadId] || []);
  }, [activeThreadId, demoMessagesByThread]);

  // Clear unread counter when new messages arrive in active thread
  useEffect(() => {
    if (!activeThread || !myId || isDemoThreadId(activeThread.id)) return;
    const unread = Number(activeThread.unreadCountByUser?.[myId]) || 0;
    if (unread > 0) {
      void api.markGgChatThreadRead(activeThread.id, myId);
      closeGgIncomingMessageNotification(activeThread.id);
    }
  }, [activeThread, myId]);

  useEffect(() => {
    const container = messagesScrollContainerRef.current;
    if (!container) return;
    try {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: messages.length > 0 ? 'smooth' : 'auto',
      });
    } catch {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, activeThreadId, activePeer?.id]);

  // Call elapsed timer while connected
  useEffect(() => {
    if (callPhase !== 'connected') {
      setCallElapsedSec(0);
      return;
    }
    const startMs = callConnectedAtMsRef.current || Date.now();
    const timer = window.setInterval(() => {
      setCallElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callPhase]);

  // Adaptive WebRTC bitrate scaling (64 kbps floor -> Full HD 1080p)
  useEffect(() => {
    if (callPhase !== 'connected' || !pcRef.current) {
      if (adaptiveStatsTimerRef.current !== null) {
        window.clearInterval(adaptiveStatsTimerRef.current);
        adaptiveStatsTimerRef.current = null;
      }
      adaptiveStatsPrevRef.current = null;
      return;
    }

    const pc = pcRef.current;
    const navConn =
      typeof navigator !== 'undefined'
        ? (
            navigator as Navigator & {
              connection?: {
                effectiveType?: string;
                downlink?: number;
                saveData?: boolean;
                addEventListener?: (type: string, cb: () => void) => void;
                removeEventListener?: (type: string, cb: () => void) => void;
              };
            }
          ).connection
        : undefined;

    const getConnectionTierHint = (): 'low' | 'balanced' | 'fhd' => {
      const effectiveType = String(navConn?.effectiveType || '').toLowerCase();
      const downlink = Number(navConn?.downlink || 0);
      const saveData = Boolean(navConn?.saveData);
      if (
        saveData ||
        effectiveType === 'slow-2g' ||
        effectiveType === '2g' ||
        (downlink > 0 && downlink < 0.6)
      ) {
        return 'low';
      }
      if (effectiveType === '3g' || (downlink > 0 && downlink < 2.2)) {
        return 'balanced';
      }
      return downlink >= 2.2 || effectiveType === '4g' || !effectiveType
        ? 'fhd'
        : 'balanced';
    };

    const applyBitrateTier = async (tier: 'low' | 'balanced' | 'fhd') => {
      setCallQualityLabel(
        tier === 'low' ? '64kbps+' : tier === 'fhd' ? 'Full HD' : 'Balanced'
      );
      const audioTarget =
        tier === 'low' ? 16_000 : tier === 'fhd' ? 48_000 : 32_000;
      const videoTarget =
        tier === 'low' ? 90_000 : tier === 'fhd' ? 2_500_000 : 700_000;
      const videoScaleDown = tier === 'low' ? 3.5 : tier === 'fhd' ? 1 : 1.5;
      const maxFramerate = tier === 'low' ? 15 : tier === 'fhd' ? 30 : 24;

      for (const sender of pc.getSenders()) {
        const kind = sender.track?.kind;
        if (!kind) continue;
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          if (kind === 'audio') {
            params.encodings[0].maxBitrate = audioTarget;
          } else if (kind === 'video') {
            params.encodings[0].maxBitrate = videoTarget;
            params.encodings[0].scaleResolutionDownBy = videoScaleDown;
            params.encodings[0].maxFramerate = maxFramerate;
            params.degradationPreference =
              tier === 'fhd' ? 'balanced' : 'maintain-framerate';
          }
          await sender.setParameters(params);
        } catch {
          // Ignore sender parameter constraints not supported by a given browser
        }
      }
    };

    void applyBitrateTier(getConnectionTierHint());

    const measureAndAdapt = async () => {
      try {
        const stats = await pc.getStats();
        let availableOut = 0;
        let rtt = 0;
        let packetsSent = 0;
        let packetsLost = 0;
        let qualityLimitation = '';

        stats.forEach((report) => {
          if (
            report.type === 'candidate-pair' &&
            (report as RTCIceCandidatePairStats).state === 'succeeded'
          ) {
            const pair = report as RTCIceCandidatePairStats;
            if (typeof pair.availableOutgoingBitrate === 'number') {
              availableOut = pair.availableOutgoingBitrate;
            }
            if (typeof pair.currentRoundTripTime === 'number') {
              rtt = pair.currentRoundTripTime;
            }
          } else if (report.type === 'outbound-rtp') {
            const outReport = report as {
              packetsSent?: number;
              kind?: string;
              mediaType?: string;
              qualityLimitationReason?: string;
            };
            packetsSent += Number(outReport.packetsSent || 0);
            if (
              (outReport.kind === 'video' || outReport.mediaType === 'video') &&
              outReport.qualityLimitationReason
            ) {
              qualityLimitation = outReport.qualityLimitationReason;
            }
          } else if (report.type === 'remote-inbound-rtp') {
            packetsLost += Number(
              (report as { packetsLost?: number }).packetsLost || 0
            );
          }
        });

        const prev = adaptiveStatsPrevRef.current;
        let lossRatio = 0;
        if (prev && packetsSent > prev.packetsSent) {
          const sentDelta = packetsSent - prev.packetsSent;
          const lostDelta = Math.max(0, packetsLost - prev.packetsLost);
          lossRatio = sentDelta > 0 ? lostDelta / sentDelta : 0;
        }
        adaptiveStatsPrevRef.current = { packetsSent, packetsLost };

        const hintTier = getConnectionTierHint();
        let nextTier: 'low' | 'balanced' | 'fhd' = hintTier;
        if (
          hintTier === 'low' ||
          lossRatio >= 0.05 ||
          rtt >= 0.42 ||
          (availableOut > 0 && availableOut < 200_000) ||
          (qualityLimitation === 'bandwidth' && availableOut > 0 && availableOut < 250_000)
        ) {
          nextTier = 'low';
        } else if (
          qualityLimitation === 'bandwidth' ||
          qualityLimitation === 'cpu' ||
          (availableOut > 0 && availableOut < 900_000) ||
          lossRatio >= 0.02 ||
          rtt >= 0.22 ||
          hintTier === 'balanced'
        ) {
          nextTier = 'balanced';
        } else if (
          availableOut >= 1_100_000 &&
          lossRatio < 0.015 &&
          (rtt === 0 || rtt < 0.16)
        ) {
          nextTier = 'fhd';
        }

        await applyBitrateTier(nextTier);
      } catch {
        // Ignore transient getStats error
      }
    };

    const handleConnChange = () => {
      void measureAndAdapt();
    };
    navConn?.addEventListener?.('change', handleConnChange);

    adaptiveStatsTimerRef.current = window.setInterval(() => {
      void measureAndAdapt();
    }, 2500);

    return () => {
      navConn?.removeEventListener?.('change', handleConnChange);
      if (adaptiveStatsTimerRef.current !== null) {
        window.clearInterval(adaptiveStatsTimerRef.current);
        adaptiveStatsTimerRef.current = null;
      }
      adaptiveStatsPrevRef.current = null;
    };
  }, [callPhase]);

  const applyAudioOutputRoute = useCallback(async (routeMode: NativeAudioRouteMode) => {
    const audioEl = remoteAudioRef.current as
      | (HTMLAudioElement & {
          setSinkId?: (id: string) => Promise<void>;
          sinkId?: string;
        })
      | null;

    setNativeAudioRouteMode(routeMode);

    if (!audioEl) return;

    audioEl.muted = false;
    audioEl.volume = 1.0;

    if (audioEl.srcObject && audioEl.paused) {
      void audioEl.play().catch(() => undefined);
    }

    if (
      typeof audioEl.setSinkId === 'function' &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.enumerateDevices
    ) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter(
          (d) => d.kind === 'audiooutput' && Boolean(d.deviceId)
        );
        if (outputs.length > 0) {
          const btMatched = outputs.some((o) =>
            /bluetooth|headset|handsfree|sco|earbud|airpod/i.test(o.label)
          );
          if (btMatched) {
            setBluetoothAvailable(true);
          }

          let chosen: MediaDeviceInfo | undefined;
          if (routeMode === 'bluetooth') {
            chosen =
              outputs.find((o) =>
                /bluetooth|headset|handsfree|sco|earbud|airpod/i.test(o.label)
              ) || outputs.find((o) => o.deviceId === 'default');
          } else if (routeMode === 'speaker') {
            chosen =
              outputs.find(
                (o) =>
                  /speakerphone|loudspeaker|speaker|external/i.test(o.label) &&
                  !/earpiece|bluetooth/i.test(o.label)
              ) ||
              outputs.find(
                (o) =>
                  o.deviceId !== 'communications' &&
                  !/earpiece|receiver|handset|bluetooth/i.test(o.label)
              ) ||
              outputs.find((o) => o.deviceId === 'default') ||
              outputs[outputs.length - 1];
          } else {
            chosen =
              outputs.find((o) =>
                /earpiece|receiver|handset|phone|communications/i.test(o.label)
              ) ||
              outputs.find((o) => o.deviceId === 'communications') ||
              outputs.find((o) => o.deviceId === 'default') ||
              outputs[0];
          }

          if (chosen && audioEl.sinkId !== chosen.deviceId) {
            await audioEl.setSinkId(chosen.deviceId);
          }
        }
      } catch {
        // Fallback: browser/device restricts setSinkId; keep audioEl playing cleanly at full volume
      }
    }
  }, []);

  // Attach MediaStreams to DOM video/audio elements whenever stream, phase, or PiP state updates
  const attachStreamsToElements = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
      void remoteAudioRef.current.play().catch(() => undefined);
      void applyAudioOutputRoute(audioRouteModeRef.current);
    }
  }, [applyAudioOutputRoute]);

  useEffect(() => {
    attachStreamsToElements();
  }, [
    callPhase,
    activeCall?.mode,
    hasRemoteVideo,
    isCallMinimized,
    attachStreamsToElements,
  ]);

  useEffect(() => {
    if (callPhase === 'idle') return;
    void applyAudioOutputRoute(audioRouteMode);
  }, [audioRouteMode, callPhase, applyAudioOutputRoute]);

  // Earpiece audio call proximity sensor: turns screen off when held to ear and restores cleanly
  useEffect(() => {
    const shouldMonitorProximity =
      callPhase !== 'idle' &&
      activeCall?.mode === 'audio' &&
      audioRouteMode === 'earpiece';

    if (!shouldMonitorProximity) {
      setIsProximityNear(false);
      setNativeProximitySensorEnabled(false);
      return undefined;
    }

    setNativeProximitySensorEnabled(true);
    const unsubscribe = subscribeProximitySensorState((near) => {
      setIsProximityNear(Boolean(near));
    });

    return () => {
      unsubscribe();
      setIsProximityNear(false);
      setNativeProximitySensorEnabled(false);
    };
  }, [callPhase, activeCall?.mode, audioRouteMode]);

  const cleanupCallResources = useCallback(() => {
    activeCallGenerationRef.current += 1;
    isCallStartingOrAcceptingRef.current = false;
    stopGgIncomingRingtone();
    stopGgOutgoingRingtone();
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (reconnectTimeoutRef.current !== null) {
      window.clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (reconnectRetryTimerRef.current !== null) {
      window.clearTimeout(reconnectRetryTimerRef.current);
      reconnectRetryTimerRef.current = null;
    }
    reconnectAttemptCountRef.current = 0;
    if (onlineRecoveryUnsubRef.current) {
      onlineRecoveryUnsubRef.current();
      onlineRecoveryUnsubRef.current = null;
    }
    if (adaptiveStatsTimerRef.current !== null) {
      window.clearInterval(adaptiveStatsTimerRef.current);
      adaptiveStatsTimerRef.current = null;
    }
    adaptiveStatsPrevRef.current = null;
    setCallQualityLabel('Balanced');
    setIsCallReconnecting(false);
    if (callSessionUnsubRef.current) {
      callSessionUnsubRef.current();
      callSessionUnsubRef.current = null;
    }
    if (remoteIceUnsubRef.current) {
      remoteIceUnsubRef.current();
      remoteIceUnsubRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.onsignalingstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore close errors
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      for (const track of remoteStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      remoteStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;

    pendingIceCandidatesRef.current = [];
    pendingLocalIceRef.current = [];
    processedRemoteIceKeysRef.current.clear();
    processedOfferSdpRef.current = '';
    processedAnswerSdpRef.current = '';
    processingRemoteSdpRef.current = false;
    callConnectedAtMsRef.current = null;
    callRoleRef.current = null;
    setActiveCall(null);
    setCallPhase('idle');
    setIsCallMinimized(false);
    setMicMuted(false);
    setCameraOff(false);
    audioRouteModeRef.current = 'earpiece';
    setAudioRouteMode('earpiece');
    setHasRemoteVideo(false);
    setCallElapsedSec(0);
    setIsProximityNear(false);
    setNativeProximitySensorEnabled(false);
    setNativeActiveCallContinuity(false, false);
    resetNativeAudioRoute();
  }, []);

  // Ensure calls tear down on unmount or page leave
  useEffect(() => {
    const handleBeforeUnload = () => {
      const current = activeCallRef.current;
      if (current && current.id) {
        void api
          .updateGgCallSession(current.id, {
            status: 'ended',
            endedAt: new Date().toISOString(),
          })
          .catch(() => undefined);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      cleanupCallResources();
    };
  }, [cleanupCallResources]);

  const logCallInThread = useCallback(
    async (
      session: GgCallSession,
      callStatus: 'missed' | 'ended' | 'declined',
      durationSec = 0
    ) => {
      if (!loggedInCustomer || loggedCallIdsRef.current.has(session.id)) return;
      loggedCallIdsRef.current.add(session.id);

      const isCaller = session.callerId === loggedInCustomer.id;
      const peerObj = isCaller
        ? {
            id: session.calleeId,
            name: session.calleeName,
            profilePhotoDataUrl: session.calleeAvatar,
          }
        : {
            id: session.callerId,
            name: session.callerName,
            profilePhotoDataUrl: session.callerAvatar,
          };

      const labelMode = session.mode === 'video' ? 'Video Call' : 'Audio Call';
      const summary =
        callStatus === 'ended' && durationSec > 0
          ? `${labelMode} · ${formatDurationClock(durationSec)}`
          : callStatus === 'declined'
            ? `${labelMode} declined`
            : `Missed ${labelMode}`;

      try {
        await api.sendGgChatMessage({
          threadId: session.threadId,
          sender: {
            id: loggedInCustomer.id,
            name: loggedInCustomer.name,
            profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          },
          receiver: peerObj,
          type: 'call',
          text: summary,
          callMode: session.mode,
          callStatus,
          callDurationSec: durationSec,
        });
      } catch {
        // Non-blocking call log entry
      }
    },
    [loggedInCustomer]
  );

  const endActiveCall = useCallback(
    async (reason: 'ended' | 'missed' = 'ended') => {
      const session = activeCallRef.current;
      const durationSec = callConnectedAtMsRef.current
        ? Math.max(1, Math.round((Date.now() - callConnectedAtMsRef.current) / 1000))
        : 0;
      const wasCaller = callRoleRef.current === 'caller';
      cleanupCallResources();
      if (session) {
        try {
          await api.updateGgCallSession(session.id, {
            status: reason,
            endedAt: new Date().toISOString(),
          });
        } catch {
          // ignore
        }
        if (wasCaller || reason === 'ended') {
          await logCallInThread(session, reason, durationSec);
        }
      }
    },
    [cleanupCallResources, logCallInThread]
  );

  const drainPendingRemoteIce = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const acquireLocalMedia = useCallback(async (mode: GgCallMode) => {
    return requestUserMediaStream(mode);
  }, []);

  const setupPeerConnection = useCallback(
    (
      localStream: MediaStream,
      role: 'caller' | 'callee',
      callIdRef: { id: string },
      generation: number
    ) => {
      // Strictly ensure at most ONE active RTCPeerConnection
      if (pcRef.current) {
        try {
          pcRef.current.ontrack = null;
          pcRef.current.onicecandidate = null;
          pcRef.current.oniceconnectionstatechange = null;
          pcRef.current.onconnectionstatechange = null;
          pcRef.current.onsignalingstatechange = null;
          pcRef.current.close();
        } catch {
          // ignore close errors
        }
        pcRef.current = null;
      }

      const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
      const remoteStream = new MediaStream();
      localStreamRef.current = localStream;
      remoteStreamRef.current = remoteStream;
      pcRef.current = pc;

      for (const track of localStream.getTracks()) {
        pc.addTrack(track, localStream);
      }

      const clearReconnectState = () => {
        if (reconnectTimeoutRef.current !== null) {
          window.clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
        if (reconnectRetryTimerRef.current !== null) {
          window.clearTimeout(reconnectRetryTimerRef.current);
          reconnectRetryTimerRef.current = null;
        }
        reconnectAttemptCountRef.current = 0;
        setIsCallReconnecting(false);
      };

      const attemptIceRestart = async () => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc ||
          !activeCallRef.current
        ) {
          return;
        }
        try {
          pc.restartIce?.();
        } catch {
          // ignore if unsupported
        }
        if (
          role === 'caller' &&
          callIdRef.id &&
          !processingRemoteSdpRef.current &&
          (pc.signalingState === 'stable' || pc.signalingState === 'have-local-offer')
        ) {
          try {
            const callModeNow = activeCallRef.current?.mode || 'audio';
            const restartOffer = await pc.createOffer({
              iceRestart: true,
              offerToReceiveAudio: true,
              offerToReceiveVideo: callModeNow === 'video',
            });
            if (
              activeCallGenerationRef.current !== generation ||
              pcRef.current !== pc
            ) {
              return;
            }
            const shaped = shapeSdpForAdaptiveBandwidth(
              restartOffer.sdp || '',
              callModeNow
            );
            try {
              await pc.setLocalDescription({
                type: restartOffer.type,
                sdp: shaped,
              });
            } catch {
              await pc.setLocalDescription(restartOffer);
            }
            await api.updateGgCallSession(callIdRef.id, {
              offer: {
                type: restartOffer.type,
                sdp: pc.localDescription?.sdp || restartOffer.sdp || '',
              },
            });
          } catch {
            // Reconnect retry timer handles subsequent attempts
          }
        }
      };

      const scheduleNextIceRetry = () => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc ||
          reconnectRetryTimerRef.current !== null ||
          reconnectAttemptCountRef.current >= 3
        ) {
          return;
        }
        const delays = [1500, 5000, 6500];
        const delayMs =
          delays[Math.min(reconnectAttemptCountRef.current, delays.length - 1)];
        reconnectRetryTimerRef.current = window.setTimeout(() => {
          reconnectRetryTimerRef.current = null;
          if (
            activeCallGenerationRef.current !== generation ||
            pcRef.current !== pc
          ) {
            return;
          }
          if (
            pc.connectionState === 'connected' ||
            pc.iceConnectionState === 'connected' ||
            pc.iceConnectionState === 'completed'
          ) {
            clearReconnectState();
            return;
          }
          reconnectAttemptCountRef.current += 1;
          void attemptIceRestart();
          if (reconnectAttemptCountRef.current < 3) {
            scheduleNextIceRetry();
          }
        }, delayMs);
      };

      const beginReconnectRecovery = () => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc ||
          callPhaseRef.current === 'idle' ||
          callPhaseRef.current === 'ringing_outgoing'
        ) {
          return;
        }
        setIsCallReconnecting(true);
        if (reconnectTimeoutRef.current === null) {
          reconnectTimeoutRef.current = window.setTimeout(() => {
            reconnectTimeoutRef.current = null;
            if (
              activeCallGenerationRef.current !== generation ||
              pcRef.current !== pc
            ) {
              return;
            }
            const stillBroken =
              pc.connectionState !== 'connected' &&
              pc.iceConnectionState !== 'connected' &&
              pc.iceConnectionState !== 'completed';
            if (stillBroken && activeCallRef.current) {
              setCallError('Call ended due to lost network connection.');
              void endActiveCall('ended');
            }
          }, 18_000);
        }
        scheduleNextIceRetry();
      };

      const handleNetworkOnline = () => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc
        ) {
          return;
        }
        if (
          pc.connectionState !== 'connected' &&
          pc.iceConnectionState !== 'connected' &&
          pc.iceConnectionState !== 'completed'
        ) {
          void attemptIceRestart();
        }
      };

      if (onlineRecoveryUnsubRef.current) {
        onlineRecoveryUnsubRef.current();
        onlineRecoveryUnsubRef.current = null;
      }
      window.addEventListener('online', handleNetworkOnline);
      onlineRecoveryUnsubRef.current = () => {
        window.removeEventListener('online', handleNetworkOnline);
      };

      const handleConnectionHealthUpdate = () => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc
        ) {
          return;
        }
        const iceState = pc.iceConnectionState;
        const connState = pc.connectionState;

        if (
          connState === 'connected' ||
          iceState === 'connected' ||
          iceState === 'completed'
        ) {
          clearReconnectState();
          if (!callConnectedAtMsRef.current) {
            callConnectedAtMsRef.current = Date.now();
          }
          setCallPhase('connected');
          return;
        }

        if (connState === 'disconnected' || iceState === 'disconnected') {
          if (
            activeCallRef.current &&
            (callPhaseRef.current === 'connected' ||
              callPhaseRef.current === 'connecting')
          ) {
            beginReconnectRecovery();
          }
          return;
        }

        if (connState === 'failed' || iceState === 'failed') {
          if (
            activeCallRef.current &&
            (callPhaseRef.current === 'connected' ||
              callPhaseRef.current === 'connecting')
          ) {
            if (reconnectAttemptCountRef.current < 3) {
              beginReconnectRecovery();
              void attemptIceRestart();
            } else {
              setCallError('Call ended due to lost network connection.');
              void endActiveCall('ended');
            }
          }
          return;
        }

        if (connState === 'closed') {
          if (activeCallRef.current && callPhaseRef.current === 'connected') {
            void endActiveCall('ended');
          }
        }
      };

      pc.ontrack = (event) => {
        if (activeCallGenerationRef.current !== generation || pcRef.current !== pc) {
          return;
        }
        const incomingStream = event.streams?.[0];
        if (incomingStream) {
          for (const t of incomingStream.getTracks()) {
            const exists = remoteStream.getTracks().some((ex) => ex.id === t.id);
            if (!exists) {
              remoteStream.addTrack(t);
            }
          }
        } else if (event.track) {
          const exists = remoteStream.getTracks().some((ex) => ex.id === event.track.id);
          if (!exists) {
            remoteStream.addTrack(event.track);
          }
        }
        setHasRemoteVideo(remoteStream.getVideoTracks().length > 0);
        attachStreamsToElements();
      };

      pc.onicecandidate = (event) => {
        if (
          activeCallGenerationRef.current !== generation ||
          pcRef.current !== pc ||
          !event.candidate ||
          !loggedInCustomer?.id
        ) {
          return;
        }
        if (!callIdRef.id) {
          pendingLocalIceRef.current.push(event.candidate);
          return;
        }
        void api
          .addGgCallIceCandidate(callIdRef.id, role, {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
            senderId: loggedInCustomer.id,
          })
          .catch(() => undefined);
      };

      pc.oniceconnectionstatechange = handleConnectionHealthUpdate;
      pc.onconnectionstatechange = handleConnectionHealthUpdate;

      attachStreamsToElements();
      return pc;
    },
    [attachStreamsToElements, endActiveCall, loggedInCustomer?.id]
  );

  const attachCallListeners = useCallback(
    (
      callId: string,
      remoteRole: 'caller' | 'callee',
      pc: RTCPeerConnection,
      generation: number
    ) => {
      if (callSessionUnsubRef.current) {
        callSessionUnsubRef.current();
        callSessionUnsubRef.current = null;
      }
      if (remoteIceUnsubRef.current) {
        remoteIceUnsubRef.current();
        remoteIceUnsubRef.current = null;
      }

      callSessionUnsubRef.current = api.subscribeGgCallSession(
        callId,
        async (updatedSession) => {
          if (
            !updatedSession ||
            activeCallGenerationRef.current !== generation ||
            pcRef.current !== pc
          ) {
            return;
          }
          setActiveCall(updatedSession);

          if (
            updatedSession.status === 'rejected' ||
            updatedSession.status === 'ended' ||
            updatedSession.status === 'missed' ||
            updatedSession.status === 'busy'
          ) {
            const wasConnected = Boolean(callConnectedAtMsRef.current);
            const dur = callConnectedAtMsRef.current
              ? Math.max(
                  1,
                  Math.round((Date.now() - callConnectedAtMsRef.current) / 1000)
                )
              : 0;
            const roleNow = callRoleRef.current;
            cleanupCallResources();
            if (updatedSession.status === 'rejected') {
              setCallError(`${updatedSession.calleeName} declined the call.`);
              if (roleNow === 'caller') {
                await logCallInThread(updatedSession, 'declined', 0);
              }
            } else if (updatedSession.status === 'missed') {
              setCallError('No answer from customer.');
            } else if (wasConnected && roleNow === 'caller') {
              await logCallInThread(updatedSession, 'ended', dur);
            }
            return;
          }

          // Caller receives initial or renegotiated Answer SDP (strictly deduplicated)
          if (
            updatedSession.status === 'accepted' &&
            updatedSession.answer?.sdp &&
            callRoleRef.current === 'caller'
          ) {
            if (ringTimeoutRef.current !== null) {
              window.clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
            const nextAnswerSdp = updatedSession.answer.sdp;
            if (
              nextAnswerSdp &&
              nextAnswerSdp !== processedAnswerSdpRef.current &&
              !processingRemoteSdpRef.current &&
              pc.signalingState === 'have-local-offer'
            ) {
              processingRemoteSdpRef.current = true;
              processedAnswerSdpRef.current = nextAnswerSdp;
              try {
                await pc.setRemoteDescription(
                  new RTCSessionDescription({
                    type: updatedSession.answer.type as RTCSdpType,
                    sdp: nextAnswerSdp,
                  })
                );
                await drainPendingRemoteIce(pc);
                if (activeCallGenerationRef.current !== generation) return;
                if (!callConnectedAtMsRef.current) {
                  callConnectedAtMsRef.current = Date.now();
                }
                setCallPhase('connected');
                setIsCallReconnecting(false);
              } catch {
                processedAnswerSdpRef.current = '';
                setCallError('Call connection setup failed. Please try again.');
              } finally {
                processingRemoteSdpRef.current = false;
              }
            }
          }

          // Callee handles renegotiated Offer SDP (e.g. caller triggered ICE restart)
          if (
            updatedSession.status === 'accepted' &&
            updatedSession.offer?.sdp &&
            callRoleRef.current === 'callee'
          ) {
            const nextOfferSdp = updatedSession.offer.sdp;
            if (
              nextOfferSdp &&
              nextOfferSdp !== processedOfferSdpRef.current &&
              !processingRemoteSdpRef.current &&
              (pc.signalingState === 'stable' ||
                pc.signalingState === 'have-local-pranswer')
            ) {
              processingRemoteSdpRef.current = true;
              processedOfferSdpRef.current = nextOfferSdp;
              try {
                await pc.setRemoteDescription(
                  new RTCSessionDescription({
                    type: updatedSession.offer.type as RTCSdpType,
                    sdp: nextOfferSdp,
                  })
                );
                await drainPendingRemoteIce(pc);
                const renegotiatedAnswer = await pc.createAnswer();
                const shaped = shapeSdpForAdaptiveBandwidth(
                  renegotiatedAnswer.sdp || '',
                  updatedSession.mode
                );
                try {
                  await pc.setLocalDescription({
                    type: renegotiatedAnswer.type,
                    sdp: shaped,
                  });
                } catch {
                  await pc.setLocalDescription(renegotiatedAnswer);
                }
                if (activeCallGenerationRef.current !== generation) return;
                await api.updateGgCallSession(callId, {
                  answer: {
                    type: renegotiatedAnswer.type,
                    sdp: pc.localDescription?.sdp || renegotiatedAnswer.sdp || '',
                  },
                });
              } catch {
                // ignore transient renegotiation failure; retry timer continues
              } finally {
                processingRemoteSdpRef.current = false;
              }
            }
          }
        },
        (err) => {
          setCallError(formatApiError(err, 'Call connection interrupted.'));
        }
      );

      remoteIceUnsubRef.current = api.subscribeGgCallIceCandidates(
        callId,
        remoteRole,
        async (cand) => {
          if (
            activeCallGenerationRef.current !== generation ||
            pcRef.current !== pc ||
            !cand.candidate
          ) {
            return;
          }
          const iceKey = `${cand.candidate}|${cand.sdpMid ?? ''}|${
            typeof cand.sdpMLineIndex === 'number' ? cand.sdpMLineIndex : ''
          }`;
          if (processedRemoteIceKeysRef.current.has(iceKey)) {
            return;
          }
          processedRemoteIceKeysRef.current.add(iceKey);

          const iceInit: RTCIceCandidateInit = {
            candidate: cand.candidate,
            sdpMid: cand.sdpMid ?? undefined,
            sdpMLineIndex:
              typeof cand.sdpMLineIndex === 'number'
                ? cand.sdpMLineIndex
                : undefined,
          };
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(iceInit));
            } catch {
              // ignore stale candidate
            }
          } else {
            pendingIceCandidatesRef.current.push(iceInit);
          }
        },
        () => undefined
      );
    },
    [cleanupCallResources, drainPendingRemoteIce, logCallInThread]
  );

  const closeAllInboxModals = useCallback(() => {
    setQrModalOpen(false);
    setFeaturePanelKey(null);
    setOverflowMenuOpen(false);
    setShowContactFallback(false);
    setPhoneAuthOpen(false);
    setBatterySetupModalOpen(false);
    setFeedOverlaysCloseSignal((n) => n + 1);
    setInspectedPeer(null);
    setConfirmRemoveInspectedConnId(null);
    setConfirmBlockInspectedPeer(false);
    setCameraDraftMedia(null);
  }, []);

  const closeAllChatModals = useCallback(() => {
    setChatMenuMoreOpen(false);
    setChatMenuOpen(false);
    setContactProfileOpen(false);
    setChatSearchOpen(false);
    setChatSearchQuery('');
    setChatMediaDrawerOpen(false);
    setChatThemeModalOpen(false);
    setReportModalOpen(false);
    setCameraDraftMedia(null);
  }, []);

  const persistDemoThreadsList = useCallback(
    (updater: (prev: GgChatThread[]) => GgChatThread[]) => {
      setDemoThreads((prev) => {
        const next = updater(prev);
        if (myId && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `gg_demo_threads_${myId}`,
              JSON.stringify(next.slice(0, 60))
            );
          } catch {
            // ignore storage quota errors
          }
        }
        return next;
      });
    },
    [myId]
  );

  const persistDemoMessagesMap = useCallback(
    (
      updater: (
        prev: Record<string, GgChatMessage[]>
      ) => Record<string, GgChatMessage[]>
    ) => {
      setDemoMessagesByThread((prev) => {
        const next = updater(prev);
        if (myId && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `gg_demo_messages_${myId}`,
              JSON.stringify(next)
            );
          } catch {
            // ignore storage quota errors
          }
        }
        return next;
      });
    },
    [myId]
  );

  const getOrCreateLocalDemoThread = useCallback(
    (peer: CustomerChatPeer): GgChatThread => {
      const senderId = loggedInCustomer?.id || myId;
      const demoThreadId = `demo-${buildGgChatThreadId(senderId, peer.id)}`;
      const existing = demoThreads.find((t) => t.id === demoThreadId);
      if (existing) return existing;

      const sortedPair = [
        {
          id: senderId,
          name: loggedInCustomer?.name || 'Customer',
          avatar: loggedInCustomer?.profilePhotoDataUrl,
        },
        {
          id: peer.id,
          name: peer.savedContactName || peer.name || 'Customer',
          avatar: peer.profilePhotoDataUrl,
        },
      ].sort((a, b) => a.id.localeCompare(b.id));
      const nowIso = new Date().toISOString();
      const created: GgChatThread = {
        id: demoThreadId,
        participantIds: [sortedPair[0].id, sortedPair[1].id],
        participantAId: sortedPair[0].id,
        participantAName: sortedPair[0].name,
        participantAAvatar: sortedPair[0].avatar,
        participantBId: sortedPair[1].id,
        participantBName: sortedPair[1].name,
        participantBAvatar: sortedPair[1].avatar,
        lastMessageText: '',
        lastMessageType: 'text',
        lastSenderId: senderId,
        unreadCountByUser: {
          [sortedPair[0].id]: 0,
          [sortedPair[1].id]: 0,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistDemoThreadsList((prev) =>
        prev.some((t) => t.id === demoThreadId) ? prev : [created, ...prev]
      );
      return created;
    },
    [
      loggedInCustomer?.id,
      loggedInCustomer?.name,
      loggedInCustomer?.profilePhotoDataUrl,
      myId,
      demoThreads,
      persistDemoThreadsList,
    ]
  );

  const upsertRealThreadAndMessage = useCallback(
    (updatedThread: GgChatThread, sentMessage?: GgChatMessage) => {
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === updatedThread.id);
        const next =
          idx >= 0
            ? prev.map((t, i) => (i === idx ? updatedThread : t))
            : [updatedThread, ...prev];
        return [...next].sort((a, b) =>
          String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
        );
      });
      if (sentMessage) {
        seenActiveMessageIdsRef.current.add(sentMessage.id);
        setMessages((prev) =>
          prev.some((m) => m.id === sentMessage.id)
            ? prev
            : [...prev, sentMessage]
        );
      }
    },
    []
  );

  const startOutgoingCall = async (
    mode: GgCallMode,
    explicitPeer?: CustomerChatPeer
  ) => {
    const targetPeer = explicitPeer || activePeer;
    if (!loggedInCustomer || !targetPeer) return;
    if (
      isCallStartingOrAcceptingRef.current ||
      activeCallRef.current ||
      callPhaseRef.current !== 'idle' ||
      pcRef.current
    ) {
      return;
    }
    if (twoWayBlockedIdSet.has(targetPeer.id)) {
      setCallError(`Calls are blocked between you and ${targetPeer.name}.`);
      return;
    }
    if (explicitPeer) {
      const safeExplicitPeer = sanitizePeerForInspect(explicitPeer);
      closeAllInboxModals();
      closeAllChatModals();
      setBottomTab('chats');
      setSidebarTab('chats');
      setChatFilter('all');
      setSearchText('');
      setActivePeerOverride(safeExplicitPeer);
      setInboxSubView('main');
      pendingDirectChatPeerIdRef.current = safeExplicitPeer.id;

      if (safeExplicitPeer.isDemo || isDemoEntityId(safeExplicitPeer.id)) {
        const demoThread = getOrCreateLocalDemoThread(safeExplicitPeer);
        setActiveThreadId(demoThread.id);
        setMessages(demoMessagesByThreadRef.current[demoThread.id] || []);
        setMessagesLoading(false);
      } else {
        const matchedExistingThread = allThreads.find(
          (t) =>
            !isDemoThreadId(t.id) &&
            ((t.participantAId === loggedInCustomer.id &&
              t.participantBId === safeExplicitPeer.id) ||
              (t.participantBId === loggedInCustomer.id &&
                t.participantAId === safeExplicitPeer.id))
        );
        if (matchedExistingThread) {
          setActiveThreadId(matchedExistingThread.id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      }
    }

    if (targetPeer.isDemo || isDemoEntityId(targetPeer.id)) {
      setChatToast(
        `Live ${mode === 'video' ? 'video' : 'audio'} calls are available with registered GG MESSAGE users. ${targetPeer.name} is a demo profile.`
      );
      return;
    }

    isCallStartingOrAcceptingRef.current = true;
    const generation = activeCallGenerationRef.current + 1;
    activeCallGenerationRef.current = generation;

    lastCallAttemptRef.current = { mode, peer: targetPeer };

    void unlockGgAudio();
    const btAvailNow = isNativeBluetoothAvailable();
    setBluetoothAvailable(btAvailNow);
    const initialRoute: NativeAudioRouteMode = btAvailNow
      ? 'bluetooth'
      : mode === 'video'
        ? 'speaker'
        : 'earpiece';
    audioRouteModeRef.current = initialRoute;
    setAudioRouteMode(initialRoute);
    setNativeAudioRouteMode(initialRoute);
    setNativeActiveCallContinuity(true, mode === 'video');
    setCallError('');
    setIsCallReconnecting(false);
    setCallPhase('starting');
    setIsCallMinimized(false);
    callRoleRef.current = 'caller';

    try {
      // CRITICAL: capture media synchronously on the tap/click gesture BEFORE any Firestore I/O
      const localStream = await acquireLocalMedia(mode);
      if (activeCallGenerationRef.current !== generation) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = localStream;

      const matchingThread =
        (activeThread &&
          !isDemoThreadId(activeThread.id) &&
          (activeThread.participantAId === targetPeer.id ||
            activeThread.participantBId === targetPeer.id) &&
          activeThread) ||
        (await api.getOrCreateGgChatThread(
          {
            id: loggedInCustomer.id,
            name: loggedInCustomer.name,
            profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          },
          targetPeer
        ));
      if (activeCallGenerationRef.current !== generation) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }
      upsertRealThreadAndMessage(matchingThread);
      setActiveThreadId(matchingThread.id);
      const thread = matchingThread;

      const callIdRef = { id: '' };
      const pc = setupPeerConnection(localStream, 'caller', callIdRef, generation);

      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: mode === 'video',
      });
      if (activeCallGenerationRef.current !== generation) return;
      const shapedOfferSdp = shapeSdpForAdaptiveBandwidth(offer.sdp || '', mode);
      try {
        await pc.setLocalDescription({ type: offer.type, sdp: shapedOfferSdp });
      } catch {
        await pc.setLocalDescription(offer);
      }

      const session = await api.createGgCallSession({
        threadId: thread.id,
        caller: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        callee: targetPeer,
        mode,
        offer: {
          type: offer.type,
          sdp: pc.localDescription?.sdp || offer.sdp || '',
        },
      });
      if (activeCallGenerationRef.current !== generation) {
        void api
          .updateGgCallSession(session.id, {
            status: 'ended',
            endedAt: new Date().toISOString(),
          })
          .catch(() => undefined);
        return;
      }

      callIdRef.id = session.id;
      setActiveCall(session);
      setCallPhase('ringing_outgoing');
      isCallStartingOrAcceptingRef.current = false;

      // Flush any early ICE candidates gathered before Firestore doc returned
      const bufferedIce = [...pendingLocalIceRef.current];
      pendingLocalIceRef.current = [];
      for (const c of bufferedIce) {
        void api
          .addGgCallIceCandidate(session.id, 'caller', {
            candidate: c.candidate,
            sdpMid: c.sdpMid,
            sdpMLineIndex: c.sdpMLineIndex,
            senderId: loggedInCustomer.id,
          })
          .catch(() => undefined);
      }

      attachCallListeners(session.id, 'callee', pc, generation);

      ringTimeoutRef.current = window.setTimeout(() => {
        if (
          activeCallGenerationRef.current === generation &&
          activeCallRef.current?.id === session.id &&
          callPhaseRef.current === 'ringing_outgoing'
        ) {
          void endActiveCall('missed');
          setCallError(`${targetPeer.name} did not answer.`);
        }
      }, 45_000);
    } catch (err) {
      cleanupCallResources();
      setCallError(formatCallFailureMessage(err, 'Could not start call.'));
    } finally {
      if (activeCallGenerationRef.current === generation) {
        isCallStartingOrAcceptingRef.current = false;
      }
    }
  };

  const acceptIncomingCall = useCallback(
    async (incoming: GgCallSession) => {
      if (!loggedInCustomer) return;
      if (
        isCallStartingOrAcceptingRef.current ||
        activeCallRef.current ||
        callPhaseRef.current !== 'idle' ||
        pcRef.current
      ) {
        return;
      }
      if (twoWayBlockedIdSet.has(incoming.callerId)) {
        stopGgIncomingRingtone(incoming.id);
        closeGgIncomingCallNotification(incoming.id);
        setDismissedCallIds((prev) =>
          prev.includes(incoming.id) ? prev : [...prev, incoming.id]
        );
        return;
      }
      stopGgIncomingRingtone(incoming.id);
      closeGgIncomingCallNotification(incoming.id);
      void unlockGgAudio();

      if (!incoming.offer?.sdp) {
        setCallError('Call offer is incomplete or expired.');
        return;
      }

      isCallStartingOrAcceptingRef.current = true;
      const generation = activeCallGenerationRef.current + 1;
      activeCallGenerationRef.current = generation;

      lastCallAttemptRef.current = {
        mode: incoming.mode,
        peer: {
          id: incoming.callerId,
          name: incoming.callerName,
          profilePhotoDataUrl: incoming.callerAvatar,
        },
      };

      const btAvailNow = isNativeBluetoothAvailable();
      setBluetoothAvailable(btAvailNow);
      const initialRoute: NativeAudioRouteMode = btAvailNow
        ? 'bluetooth'
        : incoming.mode === 'video'
          ? 'speaker'
          : 'earpiece';
      audioRouteModeRef.current = initialRoute;
      setAudioRouteMode(initialRoute);
      setNativeAudioRouteMode(initialRoute);
      setNativeActiveCallContinuity(true, incoming.mode === 'video');
      setCallError('');
      setIsCallReconnecting(false);
      setCallPhase('connecting');
      setIsCallMinimized(false);
      callRoleRef.current = 'callee';

      // Open the caller's conversation thread seamlessly
      setActiveThreadId(incoming.threadId);
      setActivePeerOverride({
        id: incoming.callerId,
        name: incoming.callerName,
        profilePhotoDataUrl: incoming.callerAvatar,
      });

      try {
        // CRITICAL: capture media synchronously on the click/tap gesture first
        const localStream = await acquireLocalMedia(incoming.mode);
        if (activeCallGenerationRef.current !== generation) {
          localStream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = localStream;

        const callIdRef = { id: incoming.id };
        const pc = setupPeerConnection(localStream, 'callee', callIdRef, generation);

        processedOfferSdpRef.current = incoming.offer.sdp;
        await pc.setRemoteDescription(
          new RTCSessionDescription({
            type: incoming.offer.type as RTCSdpType,
            sdp: incoming.offer.sdp,
          })
        );
        if (activeCallGenerationRef.current !== generation) return;
        await drainPendingRemoteIce(pc);

        const answer = await pc.createAnswer();
        if (activeCallGenerationRef.current !== generation) return;
        const shapedAnswerSdp = shapeSdpForAdaptiveBandwidth(
          answer.sdp || '',
          incoming.mode
        );
        try {
          await pc.setLocalDescription({
            type: answer.type,
            sdp: shapedAnswerSdp,
          });
        } catch {
          await pc.setLocalDescription(answer);
        }

        const updated = await api.updateGgCallSession(incoming.id, {
          status: 'accepted',
          answer: {
            type: answer.type,
            sdp: pc.localDescription?.sdp || answer.sdp || '',
          },
          answeredAt: new Date().toISOString(),
        });
        if (activeCallGenerationRef.current !== generation) return;

        setActiveCall(updated || incoming);
        if (!callConnectedAtMsRef.current) {
          callConnectedAtMsRef.current = Date.now();
        }
        setCallPhase('connected');
        isCallStartingOrAcceptingRef.current = false;

        const bufferedIce = [...pendingLocalIceRef.current];
        pendingLocalIceRef.current = [];
        for (const c of bufferedIce) {
          void api
            .addGgCallIceCandidate(incoming.id, 'callee', {
              candidate: c.candidate,
              sdpMid: c.sdpMid,
              sdpMLineIndex: c.sdpMLineIndex,
              senderId: loggedInCustomer.id,
            })
            .catch(() => undefined);
        }

        attachCallListeners(incoming.id, 'caller', pc, generation);
      } catch (err) {
        cleanupCallResources();
        setCallError(formatCallFailureMessage(err, 'Could not connect call.'));
      } finally {
        if (activeCallGenerationRef.current === generation) {
          isCallStartingOrAcceptingRef.current = false;
        }
      }
    },
    [
      acquireLocalMedia,
      attachCallListeners,
      cleanupCallResources,
      drainPendingRemoteIce,
      loggedInCustomer,
      setupPeerConnection,
      twoWayBlockedIdSet,
    ]
  );

  const declineIncomingCall = useCallback(async (incoming: GgCallSession) => {
    stopGgIncomingRingtone(incoming.id);
    closeGgIncomingCallNotification(incoming.id);
    setDismissedCallIds((prev) =>
      prev.includes(incoming.id) ? prev : [...prev, incoming.id]
    );
    try {
      await api.updateGgCallSession(incoming.id, {
        status: 'rejected',
        endedAt: new Date().toISOString(),
      });
    } catch {
      // ignore
    }
  }, []);

  // Auto-accept when launched from StartPortal's global incoming call modal
  useEffect(() => {
    if (!autoAcceptCallId || !loggedInCustomer) return;
    if (autoAcceptedIdsRef.current.has(autoAcceptCallId)) return;
    const match = incomingCalls.find((c) => c.id === autoAcceptCallId);
    if (match) {
      autoAcceptedIdsRef.current.add(autoAcceptCallId);
      onConsumeAutoAcceptCall?.();
      void acceptIncomingCall(match);
    }
  }, [
    autoAcceptCallId,
    incomingCalls,
    loggedInCustomer,
    acceptIncomingCall,
    onConsumeAutoAcceptCall,
  ]);

  const toggleMuteMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    setMicMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !cameraOff;
    for (const track of stream.getVideoTracks()) {
      track.enabled = !nextOff;
    }
    setCameraOff(nextOff);
  };

  const selectAudioRouteMode = async (nextMode: NativeAudioRouteMode) => {
    audioRouteModeRef.current = nextMode;
    setAudioRouteMode(nextMode);
    await applyAudioOutputRoute(nextMode);
  };

  const toggleSpeakerRoute = async () => {
    const nextMode: NativeAudioRouteMode =
      audioRouteModeRef.current === 'speaker' ? 'earpiece' : 'speaker';
    await selectAudioRouteMode(nextMode);
  };

  const toggleBluetoothRoute = async () => {
    const fallbackMode: NativeAudioRouteMode =
      activeCallRef.current?.mode === 'video' ? 'speaker' : 'earpiece';
    const nextMode: NativeAudioRouteMode =
      audioRouteModeRef.current === 'bluetooth' ? fallbackMode : 'bluetooth';
    await selectAudioRouteMode(nextMode);
  };

  const switchCamera = async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || !pc || activeCall?.mode !== 'video') return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      let nextCamStream: MediaStream;
      try {
        nextCamStream = await navigator.mediaDevices.getUserMedia({
          video: getNetworkAwareVideoConstraints(nextFacing),
        });
      } catch {
        nextCamStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
        });
      }
      const newVideoTrack = nextCamStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }
      for (const oldTrack of stream.getVideoTracks()) {
        oldTrack.stop();
        stream.removeTrack(oldTrack);
      }
      newVideoTrack.enabled = !cameraOff;
      stream.addTrack(newVideoTrack);
      setFacingMode(nextFacing);
      attachStreamsToElements();
    } catch {
      setCallError('Could not switch camera on this device.');
    }
  };

  // --- Direct Chat, Friend Requests & Contact Sync Handlers ---
  const getConnectionForPeer = useCallback(
    (peerId: string): GgConnectionRecord | undefined => {
      if (!myId || !peerId || peerId === myId) return undefined;
      let fallbackPending: GgConnectionRecord | undefined;
      for (const c of connections) {
        const isPair =
          (c.requesterId === myId && c.receiverId === peerId) ||
          (c.receiverId === myId && c.requesterId === peerId);
        if (!isPair) continue;
        if (c.status === 'accepted') return c;
        if (c.status === 'pending' && !fallbackPending) {
          fallbackPending = c;
        }
      }
      return fallbackPending;
    },
    [connections, myId]
  );

  const handleSendFriendRequest = async (peer: CustomerChatPeer) => {
    if (!loggedInCustomer || !peer.id || peer.id === loggedInCustomer.id) return;
    if (twoWayBlockedIdSet.has(peer.id)) {
      setChatError('Unblock this user first to send a friend request.');
      return;
    }
    if (peer.isDemo || isDemoEntityId(peer.id)) {
      setDemoPendingFriendIds((prev) => {
        const next = new Set(prev);
        next.add(peer.id);
        try {
          if (typeof window !== 'undefined' && myId) {
            window.localStorage.setItem(
              `gg_demo_sent_reqs_${myId}`,
              JSON.stringify(Array.from(next))
            );
          }
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setChatToast(`Friend request sent to ${peer.savedContactName || peer.name}.`);
      return;
    }
    setChatError('');
    setConnectionBusyPeerId(peer.id);
    try {
      await api.sendGgConnectionRequest({
        requester: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        receiver: peer,
      });
      setChatToast(`Friend request sent to ${peer.savedContactName || peer.name}.`);
    } catch (err) {
      setChatError(formatApiError(err, 'Could not send friend request.'));
    } finally {
      setConnectionBusyPeerId(null);
    }
  };

  const handleCancelOrRemoveConnection = async (
    conn: GgConnectionRecord,
    peerName: string
  ) => {
    if (!loggedInCustomer) return;
    const otherId =
      conn.requesterId === loggedInCustomer.id
        ? conn.receiverId
        : conn.requesterId;
    setChatError('');
    setConnectionBusyPeerId(otherId);
    try {
      await api.cancelOrRemoveGgConnection(conn.id, loggedInCustomer.id);
      setConfirmRemoveInspectedConnId(null);
      setChatToast(
        conn.status === 'pending'
          ? 'Friend request cancelled.'
          : `Removed ${peerName} from your friends.`
      );
    } catch (err) {
      setChatError(formatApiError(err, 'Could not update friend connection.'));
    } finally {
      setConnectionBusyPeerId(null);
    }
  };

  const handleCancelDemoFriendRequest = useCallback(
    (peer: CustomerChatPeer) => {
      if (!peer?.id) return;
      setDemoPendingFriendIds((prev) => {
        const next = new Set(prev);
        next.delete(peer.id);
        try {
          if (typeof window !== 'undefined' && myId) {
            window.localStorage.setItem(
              `gg_demo_sent_reqs_${myId}`,
              JSON.stringify(Array.from(next))
            );
          }
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setChatToast('Friend request cancelled.');
    },
    [myId]
  );

  const handleRespondConnection = async (
    conn: GgConnectionRecord,
    decision: 'accepted' | 'rejected',
    peerForChat?: CustomerChatPeer
  ) => {
    if (!loggedInCustomer) return;
    setChatError('');
    const otherId =
      conn.requesterId === loggedInCustomer.id
        ? conn.receiverId
        : conn.requesterId;
    if (decision === 'accepted' && twoWayBlockedIdSet.has(otherId)) {
      setChatError('Unblock this user before accepting a friend request.');
      return;
    }
    setConnectionBusyPeerId(otherId);
    try {
      await api.respondGgConnectionRequest({
        connectionId: conn.id,
        responderId: loggedInCustomer.id,
        decision,
      });
      if (decision === 'accepted') {
        setChatToast(
          `You and ${peerForChat?.savedContactName || peerForChat?.name || 'Customer'} are now friends.`
        );
      } else {
        setChatToast('Friend request declined.');
      }
      if (decision === 'accepted' && peerForChat && !inspectedPeer && bottomTab !== 'feed') {
        const thread = await api.getOrCreateGgChatThread(
          {
            id: loggedInCustomer.id,
            name: loggedInCustomer.name,
            profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          },
          peerForChat
        );
        setActivePeerOverride(peerForChat);
        setActiveThreadId(thread.id);
        setSidebarTab('chats');
      }
    } catch (err) {
      setChatError(formatApiError(err, 'Could not update connection request.'));
    } finally {
      setConnectionBusyPeerId(null);
    }
  };

  const handleOpenDirectChat = useCallback(
    async (peer: CustomerChatPeer) => {
      if (!loggedInCustomer || !peer?.id || peer.id === loggedInCustomer.id) {
        return;
      }
      if (twoWayBlockedIdSet.has(peer.id)) {
        setChatToast(`Messaging is unavailable because ${peer.name} is blocked.`);
        return;
      }
      const isDemoPeer = Boolean(peer.isDemo || isDemoEntityId(peer.id));
      if (isDemoPeer && !demoModeEnabled) {
        setChatToast('Demo profiles are currently turned off.');
        return;
      }

      void unlockGgAudio();
      playGgMessageTapSound();
      closeAllInboxModals();
      closeAllChatModals();

      const safePeer = sanitizePeerForInspect(peer);
      setKnownPeersMap((prev) => ({
        ...prev,
        [safePeer.id]: {
          ...(prev[safePeer.id] || {}),
          ...safePeer,
          savedContactName:
            prev[safePeer.id]?.savedContactName || safePeer.savedContactName,
        },
      }));

      setChatError('');
      setBottomTab('chats');
      setSidebarTab('chats');
      setChatFilter('all');
      setSearchText('');
      setInboxSubView('main');
      setActivePeerOverride(safePeer);
      pendingDirectChatPeerIdRef.current = safePeer.id;

      if (isDemoPeer) {
        const demoThread = getOrCreateLocalDemoThread(safePeer);
        setActiveThreadId(demoThread.id);
        setMessages(demoMessagesByThreadRef.current[demoThread.id] || []);
        setMessagesLoading(false);
        return;
      }

      const existingThread = threads.find(
        (t) =>
          (t.participantAId === loggedInCustomer.id &&
            t.participantBId === safePeer.id) ||
          (t.participantBId === loggedInCustomer.id &&
            t.participantAId === safePeer.id)
      );
      if (existingThread) {
        setActiveThreadId(existingThread.id);
        return;
      }

      setActiveThreadId(null);
      setMessages([]);
      try {
        const thread = await api.getOrCreateGgChatThread(
          {
            id: loggedInCustomer.id,
            name: loggedInCustomer.name,
            profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          },
          safePeer
        );
        upsertRealThreadAndMessage(thread);
        if (pendingDirectChatPeerIdRef.current === safePeer.id) {
          setActiveThreadId(thread.id);
        }
      } catch (err) {
        if (pendingDirectChatPeerIdRef.current === safePeer.id) {
          setChatError(formatApiError(err, 'Could not open conversation.'));
        }
      }
    },
    [
      loggedInCustomer,
      threads,
      twoWayBlockedIdSet,
      demoModeEnabled,
      closeAllInboxModals,
      closeAllChatModals,
      sanitizePeerForInspect,
      getOrCreateLocalDemoThread,
      upsertRealThreadAndMessage,
    ]
  );

  const persistSyncedContacts = useCallback(
    (incomingPeers: CustomerChatPeer[]) => {
      if (!myId) return;
      setSyncedContacts((prev) => {
        const map = new Map<string, CustomerChatPeer>();
        for (const item of prev) {
          map.set(item.id, item);
        }
        for (const item of incomingPeers) {
          map.set(item.id, { ...(map.get(item.id) || {}), ...item });
        }
        const merged = Array.from(map.values()).sort((a, b) =>
          (a.savedContactName || a.name).localeCompare(
            b.savedContactName || b.name
          )
        );
        try {
          window.localStorage.setItem(
            `gg_synced_contacts_${myId}`,
            JSON.stringify(merged)
          );
        } catch {
          // ignore quota error
        }
        return merged;
      });
      if (incomingPeers.length > 0) {
        setKnownPeersMap((prev) => {
          const next = { ...prev };
          for (const p of incomingPeers) {
            next[p.id] = p;
          }
          return next;
        });
      }
    },
    [myId]
  );

  const persistRawDeviceContacts = useCallback(
    (entries: ExtractedPhoneEntry[]) => {
      if (!myId || entries.length === 0) return;
      setDeviceContacts((prev) => {
        const map = new Map<string, SavedPhoneContactEntry>();
        for (const item of prev) {
          if (item.normalizedKey) {
            map.set(item.normalizedKey, item);
          }
        }
        for (const entry of entries) {
          const cleanPhone = String(entry.phone || '').trim();
          const key = extractCoreSubscriberDigits(cleanPhone) || normalizeContactDigitsKey(cleanPhone);
          if (!key) continue;
          const cleanName = entry.name ? String(entry.name).trim().slice(0, 120) : '';
          const existing = map.get(key);
          map.set(key, {
            name: cleanName || existing?.name || undefined,
            phone: cleanPhone || existing?.phone || key,
            normalizedKey: key,
          });
        }
        const merged = Array.from(map.values())
          .sort((a, b) => (a.name || a.phone).localeCompare(b.name || b.phone))
          .slice(0, 2500);
        try {
          window.localStorage.setItem(
            `gg_device_contacts_${myId}`,
            JSON.stringify(merged)
          );
        } catch {
          // ignore localStorage quota overflow on very large phonebooks
        }
        return merged;
      });
    },
    [myId]
  );

  const matchAndSavePhoneEntries = useCallback(
    async (entries: ExtractedPhoneEntry[]) => {
      if (!myId) return;
      if (entries.length === 0) {
        setContactSyncError('No valid phone numbers were found to match.');
        return;
      }
      persistRawDeviceContacts(entries);
      setContactSyncError('');
      setContactSyncNotice('');
      setSyncingContacts(true);
      try {
        const matched = await api.matchGgMessageContactsByPhones(myId, entries);
        if (matched.length === 0) {
          setContactSyncNotice(
            `Saved ${entries.length} phone contact${entries.length > 1 ? 's' : ''}. Invite them below — they will auto-appear here as soon as they join GG MESSAGE.`
          );
          return;
        }
        persistSyncedContacts(matched);
        setContactSyncNotice(
          `Synced ${matched.length} contact${matched.length > 1 ? 's' : ''} active on GG MESSAGE. Tap any contact to chat directly.`
        );
      } catch (err) {
        setContactSyncError(
          formatApiError(err, 'Could not sync phone contacts right now.')
        );
      } finally {
        setSyncingContacts(false);
      }
    },
    [myId, persistRawDeviceContacts, persistSyncedContacts]
  );

  // Silent contact pre-sync when READ_CONTACTS was already granted + refresh on foreground resume
  useEffect(() => {
    if (!myId || !isAndroidNativeBridgeAvailable()) return undefined;

    const runSilentContactSync = () => {
      void fetchGrantedNativeContactsSilent().then((nativeContacts) => {
        if (!nativeContacts || nativeContacts.length === 0) return;
        persistRawDeviceContacts(nativeContacts);
        void api
          .matchGgMessageContactsByPhones(myId, nativeContacts)
          .then((matched) => {
            if (matched.length > 0) {
              persistSyncedContacts(matched);
            }
          })
          .catch(() => undefined);
      });
    };

    if (silentContactsSyncedForRef.current !== myId) {
      silentContactsSyncedForRef.current = myId;
      runSilentContactSync();
    }

    let handle: PluginListenerHandle | null = null;
    let cancelled = false;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          runSilentContactSync();
        }
      })
        .then((h) => {
          if (cancelled) {
            void h.remove();
          } else {
            handle = h;
          }
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      if (handle) {
        void handle.remove().catch(() => undefined);
      }
    };
  }, [myId, persistRawDeviceContacts, persistSyncedContacts]);

  // Refresh contacts automatically whenever the user opens the Contacts tab (new-chat)
  useEffect(() => {
    if (!myId || inboxSubView !== 'new-chat') return;
    if (isAndroidNativeBridgeAvailable()) {
      void fetchGrantedNativeContactsSilent().then((nativeContacts) => {
        if (!nativeContacts || nativeContacts.length === 0) return;
        persistRawDeviceContacts(nativeContacts);
        void api
          .matchGgMessageContactsByPhones(myId, nativeContacts)
          .then((matched) => {
            if (matched.length > 0) {
              persistSyncedContacts(matched);
            }
          })
          .catch(() => undefined);
      });
    } else if (deviceContacts.length > 0) {
      void api
        .matchGgMessageContactsByPhones(
          myId,
          deviceContacts.map((c) => ({ name: c.name, phone: c.phone }))
        )
        .then((matched) => {
          if (matched.length > 0) {
            persistSyncedContacts(matched);
          }
        })
        .catch(() => undefined);
    }
  }, [
    myId,
    inboxSubView,
    deviceContacts,
    persistRawDeviceContacts,
    persistSyncedContacts,
  ]);

  const isContactPickerSupported = useMemo(() => {
    if (isAndroidNativeBridgeAvailable()) return true;
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & {
      contacts?: {
        select?: (
          properties: string[],
          options?: { multiple?: boolean }
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };
    return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
  }, []);

  const handleSyncDeviceContacts = async () => {
    if (!myId) return;
    setContactSyncError('');
    setContactSyncNotice('');

    const nav = navigator as Navigator & {
      contacts?: {
        select?: (
          properties: string[],
          options?: { multiple?: boolean }
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };

    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      if (isAndroidNativeBridgeAvailable()) {
        try {
          const nativePicked = await requestNativeContacts();
          if (nativePicked && nativePicked.length > 0) {
            await matchAndSavePhoneEntries(nativePicked);
            return;
          }
          if (nativePicked && nativePicked.length === 0) {
            setContactSyncNotice('No saved phone numbers were found on this device.');
            return;
          }
        } catch (err) {
          setShowContactFallback(true);
          setContactSyncError(
            formatApiError(
              err,
              'Contacts permission denied or unavailable — use .VCF / manual number sync below.'
            )
          );
          return;
        }
      }
      setShowContactFallback(true);
      setContactSyncNotice(
        'Direct Contact Picker is not available in this browser — import a .VCF/.CSV file or enter numbers below.'
      );
      return;
    }

    try {
      const picked = await nav.contacts.select(['name', 'tel'], {
        multiple: true,
      });
      const extracted: ExtractedPhoneEntry[] = [];
      for (const c of picked || []) {
        const cname = Array.isArray(c.name) ? String(c.name[0] || '').trim() : '';
        for (const tel of c.tel || []) {
          const cleanTel = String(tel || '').trim();
          if (cleanTel.replace(/\D/g, '').length >= 7) {
            extracted.push({ name: cname || undefined, phone: cleanTel });
          }
        }
      }
      if (extracted.length > 0) {
        await matchAndSavePhoneEntries(extracted);
      }
    } catch (err) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name || '')
          : '';
      if (errName !== 'AbortError') {
        setShowContactFallback(true);
        setContactSyncError(
          'Browser blocked contact picker or it is unsupported here — use .VCF / manual number sync below.'
        );
      }
    }
  };

  const handleContactFileImport = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVCardOrCsvContacts(text);
      await matchAndSavePhoneEntries(parsed);
    } catch {
      setContactSyncError('Could not read the selected contacts file.');
    }
  };

  const handleManualPhoneSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseVCardOrCsvContacts(manualPhonesInput);
    await matchAndSavePhoneEntries(parsed);
    if (parsed.length > 0) {
      setManualPhonesInput('');
    }
  };

  // --- Voice Recording Helpers ---
  const stopVoiceMicStream = useCallback(() => {
    if (voiceRecordTimerRef.current !== null) {
      window.clearInterval(voiceRecordTimerRef.current);
      voiceRecordTimerRef.current = null;
    }
    if (voiceMicStreamRef.current) {
      for (const track of voiceMicStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      voiceMicStreamRef.current = null;
    }
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    voiceCanceledRef.current = true;
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    voiceChunksRef.current = [];
    stopVoiceMicStream();
    setIsRecordingVoice(false);
    setVoiceRecordSec(0);
  }, [stopVoiceMicStream]);

  useEffect(() => {
    return () => {
      cancelVoiceRecording();
    };
  }, [activePeer?.id, cancelVoiceRecording]);

  const startVoiceRecording = async () => {
    if (!loggedInCustomer || !activePeer || isRecordingVoice || sendingVoiceNote) {
      return;
    }
    if (twoWayBlockedIdSet.has(activePeer.id)) {
      setChatError('Voice messages are disabled for blocked accounts.');
      return;
    }
    void unlockGgAudio();
    setChatError('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setChatError(
        'Voice recording requires a modern HTTPS browser with microphone permission.'
      );
      return;
    }

    try {
      const stream = await requestUserMediaStream('audio');

      const candidateTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
          : '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, {
            mimeType: chosenMime,
            audioBitsPerSecond: 32000,
          })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });

      voiceCanceledRef.current = false;
      voiceChunksRef.current = [];
      voiceMicStreamRef.current = stream;
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          voiceChunksRef.current.push(evt.data);
        }
      };

      voiceRecordStartMsRef.current = Date.now();
      setVoiceRecordSec(0);
      setIsRecordingVoice(true);

      voiceRecordTimerRef.current = window.setInterval(() => {
        setVoiceRecordSec(
          Math.max(
            0,
            Math.floor((Date.now() - voiceRecordStartMsRef.current) / 1000)
          )
        );
      }, 250);

      recorder.start(250);
    } catch (err) {
      stopVoiceMicStream();
      setIsRecordingVoice(false);
      setChatError(formatApiError(err, 'Could not record voice note.'));
    }
  };

  const sendVoiceRecording = async () => {
    const rec = mediaRecorderRef.current;
    if (!rec || !loggedInCustomer || !activePeer || sendingVoiceNote) return;

    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - voiceRecordStartMsRef.current) / 1000)
    );
    voiceCanceledRef.current = false;
    setSendingVoiceNote(true);
    setChatError('');

    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const finalize = () => {
          const mimeType = rec.mimeType || 'audio/webm';
          const joined = new Blob(voiceChunksRef.current, { type: mimeType });
          voiceChunksRef.current = [];
          resolve(joined);
        };
        if (rec.state === 'inactive') {
          finalize();
          return;
        }
        rec.onstop = finalize;
        rec.onerror = () => reject(new Error('Voice recording failed.'));
        try {
          rec.stop();
        } catch (stopErr) {
          reject(stopErr);
        }
      });

      mediaRecorderRef.current = null;
      stopVoiceMicStream();
      setIsRecordingVoice(false);
      setVoiceRecordSec(0);

      if (voiceCanceledRef.current || blob.size <= 0) {
        setSendingVoiceNote(false);
        return;
      }

      const isDemoPeer = Boolean(activePeer.isDemo || isDemoEntityId(activePeer.id));
      const thread = isDemoPeer
        ? getOrCreateLocalDemoThread(activePeer)
        : activeThread ||
          (await api.getOrCreateGgChatThread(
            {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            activePeer
          ));
      setActiveThreadId(thread.id);

      const mime = blob.type || 'audio/webm';
      const ext = mime.includes('mp4')
        ? 'm4a'
        : mime.includes('ogg')
          ? 'ogg'
          : 'webm';
      const voiceFile = new File([blob], `gg-voice-${Date.now()}.${ext}`, {
        type: mime,
      });

      setUploadingMediaType('video');
      setUploadProgress(5);
      const record = await uploadVoiceNoteToCloudinary(voiceFile, {
        role: 'customer',
        folder: 'glamour-galleria/gg-message/voice',
        relatedEntityType: 'gg_chat',
        relatedEntityId: thread.id,
        uploadedByUid: loggedInCustomer.id,
        onProgress: (pct) => setUploadProgress(pct),
      });

      if (isDemoPeer) {
        const nowIso = new Date().toISOString();
        const previewText = `Voice message (${formatDurationClock(elapsedSec)})`;
        const demoMsg: GgChatMessage = {
          id: `demo-msg-${crypto.randomUUID()}`,
          threadId: thread.id,
          senderId: loggedInCustomer.id,
          receiverId: activePeer.id,
          senderName: loggedInCustomer.name,
          type: 'video',
          text: `Voice message · ${formatDurationClock(elapsedSec)}`,
          mediaUrl: record.secureUrl,
          mediaType: 'video',
          cloudinaryPublicId: record.publicId,
          callMode: 'audio',
          callDurationSec: elapsedSec,
          createdAt: nowIso,
        };
        const updatedThread: GgChatThread = {
          ...thread,
          lastMessageText: previewText,
          lastMessageType: 'video',
          lastSenderId: loggedInCustomer.id,
          updatedAt: nowIso,
        };
        persistDemoMessagesMap((prev) => ({
          ...prev,
          [thread.id]: [...(prev[thread.id] || []), demoMsg],
        }));
        persistDemoThreadsList((prev) => {
          const rest = prev.filter((t) => t.id !== thread.id);
          return [updatedThread, ...rest];
        });
      } else {
        const { thread: savedThread, message: savedMsg } =
          await api.sendGgChatMessage({
            threadId: thread.id,
            sender: {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            receiver: activePeer,
            type: 'audio',
            text: `Voice message · ${formatDurationClock(elapsedSec)}`,
            mediaUrl: record.secureUrl,
            mediaType: 'video',
            cloudinaryPublicId: record.publicId,
            callMode: 'audio',
            callDurationSec: elapsedSec,
          });
        upsertRealThreadAndMessage(savedThread, savedMsg);
      }

      playGgOutgoingMessageSound();
    } catch (err) {
      setChatError(
        formatApiError(err, 'Could not send voice message. Please try again.')
      );
    } finally {
      mediaRecorderRef.current = null;
      stopVoiceMicStream();
      setIsRecordingVoice(false);
      setVoiceRecordSec(0);
      setSendingVoiceNote(false);
      setUploadingMediaType(null);
      setUploadProgress(0);
    }
  };

  const clearTypingIndicatorNow = useCallback(() => {
    if (typingClearTimerRef.current !== null) {
      window.clearTimeout(typingClearTimerRef.current);
      typingClearTimerRef.current = null;
    }
    const target = typingActiveTargetRef.current;
    if (target) {
      typingActiveTargetRef.current = null;
      typingLastSentAtRef.current = 0;
      if (!isDemoThreadId(target.threadId)) {
        void api.updateGgThreadTypingStatus(target.threadId, target.userId, false);
      }
    }
  }, []);

  const notifyComposerTypingChanged = useCallback(
    (nextText: string) => {
      if (!myId || !activeThreadId || isDemoThreadId(activeThreadId)) return;
      if (!nextText.trim()) {
        clearTypingIndicatorNow();
        return;
      }
      const now = Date.now();
      typingActiveTargetRef.current = { threadId: activeThreadId, userId: myId };
      if (now - typingLastSentAtRef.current >= 2400) {
        typingLastSentAtRef.current = now;
        void api.updateGgThreadTypingStatus(activeThreadId, myId, true);
      }
      if (typingClearTimerRef.current !== null) {
        window.clearTimeout(typingClearTimerRef.current);
      }
      typingClearTimerRef.current = window.setTimeout(() => {
        typingClearTimerRef.current = null;
        clearTypingIndicatorNow();
      }, 3600);
    },
    [myId, activeThreadId, clearTypingIndicatorNow]
  );

  useEffect(() => {
    return () => {
      clearTypingIndicatorNow();
    };
  }, [activeThreadId, myId, clearTypingIndicatorNow]);

  const hasAnyRecentTyping = useMemo(() => {
    const now = Date.now();
    return threads.some((t) => {
      const map = t.typingByUser;
      if (!map) return false;
      return Object.entries(map).some(([uid, iso]) => {
        if (!uid || uid === myId || !iso) return false;
        const ms = Date.parse(iso);
        return Number.isFinite(ms) && now - ms < 12_000;
      });
    });
  }, [threads, myId]);

  useEffect(() => {
    if (!hasAnyRecentTyping) return undefined;
    setTypingNowMs(Date.now());
    const id = window.setInterval(() => {
      setTypingNowMs(Date.now());
    }, 1500);
    return () => window.clearInterval(id);
  }, [hasAnyRecentTyping]);

  const isPeerTypingInThread = useCallback(
    (
      thread: GgChatThread | null | undefined,
      peerId: string,
      nowMs: number
    ): boolean => {
      if (!thread || !peerId || twoWayBlockedIdSet.has(peerId)) {
        return false;
      }
      const iso = thread.typingByUser?.[peerId];
      if (!iso) return false;
      const ts = Date.parse(iso);
      return Number.isFinite(ts) && nowMs - ts <= 7500;
    },
    [twoWayBlockedIdSet]
  );

  const handleSendTextMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInCustomer || !activePeer) return;
    if (twoWayBlockedIdSet.has(activePeer.id)) {
      setChatError('Unblock this user first to send messages.');
      return;
    }
    void unlockGgAudio();
    const cleanText = messageInput.trim();
    if (!cleanText || sendingMessage) return;

    clearTypingIndicatorNow();
    setChatError('');
    setSendingMessage(true);
    try {
      const isDemoPeer = Boolean(activePeer.isDemo || isDemoEntityId(activePeer.id));
      if (isDemoPeer) {
        const thread = getOrCreateLocalDemoThread(activePeer);
        const nowIso = new Date().toISOString();
        const demoMsg: GgChatMessage = {
          id: `demo-msg-${crypto.randomUUID()}`,
          threadId: thread.id,
          senderId: loggedInCustomer.id,
          receiverId: activePeer.id,
          senderName: loggedInCustomer.name,
          type: 'text',
          text: cleanText,
          createdAt: nowIso,
        };
        const updatedThread: GgChatThread = {
          ...thread,
          lastMessageText: cleanText.slice(0, 1000),
          lastMessageType: 'text',
          lastSenderId: loggedInCustomer.id,
          updatedAt: nowIso,
        };
        persistDemoMessagesMap((prev) => ({
          ...prev,
          [thread.id]: [...(prev[thread.id] || []), demoMsg],
        }));
        persistDemoThreadsList((prev) => {
          const rest = prev.filter((t) => t.id !== thread.id);
          return [updatedThread, ...rest];
        });
        setActiveThreadId(thread.id);
        setMessageInput('');
        playGgOutgoingMessageSound();
      } else {
        const { thread, message: sentMsg } = await api.sendGgChatMessage({
          threadId: activeThreadId || undefined,
          sender: {
            id: loggedInCustomer.id,
            name: loggedInCustomer.name,
            profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          },
          receiver: activePeer,
          type: 'text',
          text: cleanText,
        });
        upsertRealThreadAndMessage(thread, sentMsg);
        setActiveThreadId(thread.id);
        setMessageInput('');
        playGgOutgoingMessageSound();
      }
    } catch (err) {
      setChatError(formatApiError(err, 'Could not send message. Please try again.'));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleMediaFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    expectedType: MediaResourceType
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !loggedInCustomer || !activePeer) return;
    if (twoWayBlockedIdSet.has(activePeer.id)) {
      setChatError('Unblock this user first to send photos or videos.');
      return;
    }

    setChatError('');
    setUploadingMediaType(expectedType);
    setUploadProgress(5);

    try {
      const isDemoPeer = Boolean(activePeer.isDemo || isDemoEntityId(activePeer.id));
      const thread = isDemoPeer
        ? getOrCreateLocalDemoThread(activePeer)
        : activeThread ||
          (await api.getOrCreateGgChatThread(
            {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            activePeer
          ));
      setActiveThreadId(thread.id);

      let fileToUpload = file;
      if (expectedType === 'image') {
        const compressedDataUrl = await resizeImageFileToDataUrl(file, 1200, {
          quality: 0.86,
        });
        fileToUpload = dataUrlToFile(
          compressedDataUrl,
          `gg-chat-${Date.now()}.jpg`
        );
      }

      const record = await uploadMediaToCloudinary(fileToUpload, {
        role: 'customer',
        folder: 'glamour-galleria/gg-message',
        relatedEntityType: 'gg_chat',
        relatedEntityId: thread.id,
        uploadedByUid: loggedInCustomer.id,
        allowedTypes: [expectedType],
        onProgress: (pct) => setUploadProgress(pct),
      });

      const caption = messageInput.trim();
      if (isDemoPeer) {
        const nowIso = new Date().toISOString();
        const demoMsg: GgChatMessage = {
          id: `demo-msg-${crypto.randomUUID()}`,
          threadId: thread.id,
          senderId: loggedInCustomer.id,
          receiverId: activePeer.id,
          senderName: loggedInCustomer.name,
          type: record.resourceType,
          text: caption,
          mediaUrl: record.secureUrl,
          mediaType: record.resourceType,
          cloudinaryPublicId: record.publicId,
          createdAt: nowIso,
        };
        const updatedThread: GgChatThread = {
          ...thread,
          lastMessageText:
            caption || (record.resourceType === 'video' ? 'Sent a video' : 'Sent a photo'),
          lastMessageType: record.resourceType,
          lastSenderId: loggedInCustomer.id,
          updatedAt: nowIso,
        };
        persistDemoMessagesMap((prev) => ({
          ...prev,
          [thread.id]: [...(prev[thread.id] || []), demoMsg],
        }));
        persistDemoThreadsList((prev) => {
          const rest = prev.filter((t) => t.id !== thread.id);
          return [updatedThread, ...rest];
        });
      } else {
        const { thread: savedThread, message: savedMsg } =
          await api.sendGgChatMessage({
            threadId: thread.id,
            sender: {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            receiver: activePeer,
            type: record.resourceType,
            text: caption,
            mediaUrl: record.secureUrl,
            mediaType: record.resourceType,
            cloudinaryPublicId: record.publicId,
          });
        upsertRealThreadAndMessage(savedThread, savedMsg);
      }

      if (caption) {
        setMessageInput('');
      }
      playGgOutgoingMessageSound();
    } catch (err) {
      setChatError(
        formatApiError(
          err,
          `Could not upload ${expectedType === 'video' ? 'video' : 'photo'} to Cloudinary.`
        )
      );
    } finally {
      setUploadingMediaType(null);
      setUploadProgress(0);
    }
  };

  const handleUpdateUserPrefs = useCallback(
    (patch: Partial<GgMessageUserPrefs>) => {
      setUserPrefs((prev) => {
        const next = { ...prev, ...patch };
        writeGgUserPrefs(next, myId || undefined);
        return next;
      });
    },
    [myId]
  );

  // Open chat directly when visiting via ?gg_chat=<id>&handle=<handle>
  useEffect(() => {
    if (!myId || handledDeepLinkRef.current || typeof window === 'undefined') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const ggChatParam = (
      params.get('gg_chat') ||
      params.get('handle') ||
      ''
    ).trim();
    if (!ggChatParam) return;
    handledDeepLinkRef.current = true;
    void api
      .findGgMessagePeerByHandleOrId(myId, ggChatParam)
      .then((peer) => {
        if (peer) {
          setActivePeerOverride(peer);
          setInboxSubView('main');
          void api
            .getOrCreateGgChatThread(
              {
                id: myId,
                name: loggedInCustomer?.name || 'Customer',
                profilePhotoDataUrl: loggedInCustomer?.profilePhotoDataUrl,
              },
              peer
            )
            .then((th) => setActiveThreadId(th.id))
            .catch(() => undefined);
          setChatToast(`Opened chat with ${peer.name}`);
        }
      })
      .catch(() => undefined);
  }, [myId, loggedInCustomer?.name, loggedInCustomer?.profilePhotoDataUrl]);

  const persistStarred = useCallback(
    (items: GgStarredMessageItem[]) => {
      setStarredMessages(items);
      if (!myId) return;
      try {
        window.localStorage.setItem(
          `gg_starred_messages_${myId}`,
          JSON.stringify(items)
        );
      } catch {
        // ignore storage quota errors
      }
    },
    [myId]
  );

  const toggleStarMessage = useCallback(
    (msg: GgChatMessage, peer: CustomerChatPeer) => {
      const exists = starredMessages.some((item) => item.id === msg.id);
      if (exists) {
        persistStarred(starredMessages.filter((item) => item.id !== msg.id));
        return;
      }
      const nextItem: GgStarredMessageItem = {
        id: msg.id,
        threadId: msg.threadId,
        peerId: peer.id,
        peerName: peer.name,
        text: msg.text,
        mediaUrl: msg.mediaUrl,
        createdAt: msg.createdAt,
      };
      persistStarred([nextItem, ...starredMessages].slice(0, 60));
    },
    [starredMessages, persistStarred]
  );

  const handleUnstarMessage = useCallback(
    (msgId: string) => {
      persistStarred(starredMessages.filter((item) => item.id !== msgId));
    },
    [starredMessages, persistStarred]
  );

  const handleDeleteSentMessage = useCallback(
    async (msg: GgChatMessage) => {
      if (!myId || msg.senderId !== myId) return;
      setDeletingMsgId(msg.id);
      setChatError('');
      try {
        if (isDemoThreadId(msg.threadId)) {
          const remaining = (demoMessagesByThreadRef.current[msg.threadId] || []).filter(
            (m) => m.id !== msg.id
          );
          persistDemoMessagesMap((prev) => ({
            ...prev,
            [msg.threadId]: remaining,
          }));
          const lastRemaining = remaining[remaining.length - 1];
          persistDemoThreadsList((prev) =>
            prev.map((t) =>
              t.id === msg.threadId
                ? {
                    ...t,
                    lastMessageText: lastRemaining
                      ? lastRemaining.text ||
                        (lastRemaining.type === 'video' ? 'Sent a video' : 'Sent a photo')
                      : '',
                    updatedAt: lastRemaining?.createdAt || t.updatedAt,
                  }
                : t
            )
          );
        } else {
          await api.deleteGgChatMessage(msg.threadId, msg.id, myId);
        }
        if (starredMessages.some((item) => item.id === msg.id)) {
          persistStarred(starredMessages.filter((item) => item.id !== msg.id));
        }
        setConfirmDeleteMsgId(null);
      } catch (err) {
        setChatError(formatApiError(err, 'Could not delete message.'));
      } finally {
        setDeletingMsgId(null);
      }
    },
    [
      myId,
      starredMessages,
      persistStarred,
      persistDemoMessagesMap,
      persistDemoThreadsList,
    ]
  );

  const handleCameraQuickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const type: MediaResourceType = file.type.startsWith('video/')
      ? 'video'
      : 'image';
    setCameraDraftMedia({ file, type, name: file.name });
  };

  const handleSendCameraDraftToPeer = async (peer: CustomerChatPeer) => {
    if (!loggedInCustomer || !cameraDraftMedia) return;
    setCameraSendingPeerId(peer.id);
    setChatError('');
    try {
      const safePeer = sanitizePeerForInspect(peer);
      const isDemoPeer = Boolean(safePeer.isDemo || isDemoEntityId(safePeer.id));
      const thread = isDemoPeer
        ? getOrCreateLocalDemoThread(safePeer)
        : await api.getOrCreateGgChatThread(
            {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            safePeer
          );
      let fileToUpload = cameraDraftMedia.file;
      if (cameraDraftMedia.type === 'image') {
        const compressedDataUrl = await resizeImageFileToDataUrl(
          cameraDraftMedia.file,
          1200,
          { quality: 0.86 }
        );
        fileToUpload = dataUrlToFile(
          compressedDataUrl,
          `gg-camera-${Date.now()}.jpg`
        );
      }
      const record = await uploadMediaToCloudinary(fileToUpload, {
        role: 'customer',
        folder: 'glamour-galleria/gg-message',
        relatedEntityType: 'gg_chat',
        relatedEntityId: thread.id,
        uploadedByUid: loggedInCustomer.id,
        allowedTypes: [cameraDraftMedia.type],
      });
      if (isDemoPeer) {
        const nowIso = new Date().toISOString();
        const demoMsg: GgChatMessage = {
          id: `demo-msg-${crypto.randomUUID()}`,
          threadId: thread.id,
          senderId: loggedInCustomer.id,
          receiverId: safePeer.id,
          senderName: loggedInCustomer.name,
          type: record.resourceType,
          text: '',
          mediaUrl: record.secureUrl,
          mediaType: record.resourceType,
          cloudinaryPublicId: record.publicId,
          createdAt: nowIso,
        };
        const updatedThread: GgChatThread = {
          ...thread,
          lastMessageText:
            record.resourceType === 'video' ? 'Sent a video' : 'Sent a photo',
          lastMessageType: record.resourceType,
          lastSenderId: loggedInCustomer.id,
          updatedAt: nowIso,
        };
        persistDemoMessagesMap((prev) => ({
          ...prev,
          [thread.id]: [...(prev[thread.id] || []), demoMsg],
        }));
        persistDemoThreadsList((prev) => {
          const rest = prev.filter((t) => t.id !== thread.id);
          return [updatedThread, ...rest];
        });
      } else {
        const { thread: savedThread, message: savedMsg } =
          await api.sendGgChatMessage({
            threadId: thread.id,
            sender: {
              id: loggedInCustomer.id,
              name: loggedInCustomer.name,
              profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
            },
            receiver: safePeer,
            type: record.resourceType,
            text: '',
            mediaUrl: record.secureUrl,
            mediaType: record.resourceType,
            cloudinaryPublicId: record.publicId,
          });
        upsertRealThreadAndMessage(savedThread, savedMsg);
      }
      playGgOutgoingMessageSound();
      setCameraDraftMedia(null);
      setBottomTab('chats');
      setActivePeerOverride(safePeer);
      setActiveThreadId(thread.id);
      setInboxSubView('main');
    } catch (err) {
      setChatError(
        formatApiError(err, 'Could not send captured media. Please try again.')
      );
    } finally {
      setCameraSendingPeerId(null);
    }
  };

  const handleGgSignOut = useCallback(() => {
    if (myId) {
      void api.updateClientPresence(myId, false);
    }
    onSignOut?.();
  }, [myId, onSignOut]);

  const handleOverflowAction = (action: GgOverflowMenuAction) => {
    if (action === 'settings') {
      setInboxSubView('settings');
      return;
    }
    if (action === 'logout') {
      handleGgSignOut();
      return;
    }
    setFeaturePanelKey(action);
  };

  const handleSelectSettingsSection = (section: GgSettingsSectionId) => {
    setFeaturePanelKey(section);
  };

  // Live core-subscriber normalized phone -> registered user lookup (re-matches automatically as new users join Firestore)
  const phoneKeyToLivePeerMap = useMemo(() => {
    const map = new Map<string, CustomerChatPeer>();
    for (const peer of directoryById.values()) {
      if (!peer.id || peer.id === myId) continue;
      const candidateKeys = new Set<string>();
      const coreNorm = extractCoreSubscriberDigits(peer.normalizedPhone);
      if (coreNorm) candidateKeys.add(coreNorm);
      const normKey = normalizeContactDigitsKey(peer.normalizedPhone);
      if (normKey) candidateKeys.add(normKey);
      for (const digits of peer.phoneDigitsList || []) {
        const coreD = extractCoreSubscriberDigits(digits);
        if (coreD) candidateKeys.add(coreD);
        const k = normalizeContactDigitsKey(digits);
        if (k) candidateKeys.add(k);
        if (digits.length >= 7) candidateKeys.add(digits);
      }
      for (const k of candidateKeys) {
        if (!map.has(k)) {
          map.set(k, peer);
        }
      }
    }
    return map;
  }, [directoryById, myId]);

  const { matchedRegisteredPhoneContacts, unregisteredPhoneContacts } = useMemo(() => {
    const matchedMap = new Map<string, CustomerChatPeer>();
    const unmatchedList: SavedPhoneContactEntry[] = [];

    for (const entry of deviceContacts) {
      const coreKey = extractCoreSubscriberDigits(entry.phone);
      const digitsOnly = entry.phone.replace(/\D/g, '');
      const livePeer =
        (coreKey ? phoneKeyToLivePeerMap.get(coreKey) : undefined) ||
        phoneKeyToLivePeerMap.get(entry.normalizedKey) ||
        (digitsOnly ? phoneKeyToLivePeerMap.get(digitsOnly) : undefined);

      if (livePeer && livePeer.id !== myId) {
        if (!matchedMap.has(livePeer.id)) {
          matchedMap.set(livePeer.id, {
            ...livePeer,
            savedContactName: entry.name || livePeer.savedContactName,
          });
        }
      } else {
        unmatchedList.push(entry);
      }
    }

    return {
      matchedRegisteredPhoneContacts: Array.from(matchedMap.values()),
      unregisteredPhoneContacts: unmatchedList.sort((a, b) =>
        (a.name || a.phone).localeCompare(b.name || b.phone)
      ),
    };
  }, [deviceContacts, phoneKeyToLivePeerMap, myId]);

  // Allowed authors for Stories & Feed (strictly logged-in user + matched/connected contacts only — never public strangers or blocked accounts)
  const { allowedFeedAuthorIds, feedPeersById, feedMatchedPeersList } = useMemo(() => {
    const map = new Map<string, CustomerChatPeer>();
    const addPeer = (p: CustomerChatPeer) => {
      if (!p?.id || p.id === myId || twoWayBlockedIdSet.has(p.id)) return;
      const live = directoryById.get(p.id);
      const prev = map.get(p.id);
      map.set(p.id, {
        ...(prev || {}),
        ...p,
        ...(live || {}),
        savedContactName:
          prev?.savedContactName || p.savedContactName || live?.savedContactName,
      });
    };
    for (const peer of realtimeDirectoryPeers) addPeer(peer);
    for (const peer of directoryPeers) addPeer(peer);
    for (const peer of syncedContacts) addPeer(peer);
    for (const peer of matchedRegisteredPhoneContacts) addPeer(peer);
    for (const c of connections) {
      if (c.status === 'accepted') {
        const pid = c.requesterId === myId ? c.receiverId : c.requesterId;
        const pname = c.requesterId === myId ? c.receiverName : c.requesterName;
        const pavatar = c.requesterId === myId ? c.receiverAvatar : c.requesterAvatar;
        if (pid && pid !== myId) {
          addPeer({ id: pid, name: pname, profilePhotoDataUrl: pavatar });
        }
      }
    }
    for (const th of threads) {
      const pid = th.participantAId === myId ? th.participantBId : th.participantAId;
      const pname = th.participantAId === myId ? th.participantBName : th.participantAName;
      const pavatar = th.participantAId === myId ? th.participantBAvatar : th.participantAAvatar;
      if (pid && pid !== myId) {
        addPeer({ id: pid, name: pname, profilePhotoDataUrl: pavatar });
      }
    }
    const ids = myId ? [myId, ...Array.from(map.keys())] : [];
    const peersList = Array.from(map.values()).sort((a, b) =>
      (a.savedContactName || a.name).localeCompare(b.savedContactName || b.name)
    );
    return {
      allowedFeedAuthorIds: ids,
      feedPeersById: map,
      feedMatchedPeersList: peersList,
    };
  }, [
    myId,
    realtimeDirectoryPeers,
    directoryPeers,
    syncedContacts,
    matchedRegisteredPhoneContacts,
    connections,
    threads,
    directoryById,
    twoWayBlockedIdSet,
  ]);

  const allowedFeedAuthorIdsKey = allowedFeedAuthorIds.join('|');

  useEffect(() => {
    if (!myId || allowedFeedAuthorIds.length === 0) {
      setFeedStories([]);
      setFeedPosts([]);
      return undefined;
    }
    const idsSnapshot = [...allowedFeedAuthorIds];
    const unsubStories = api.subscribeGgStories(
      idsSnapshot,
      (list) => setFeedStories(list),
      () => undefined
    );
    const unsubPosts = api.subscribeGgFeedPosts(
      idsSnapshot,
      (list) => setFeedPosts(list),
      () => undefined
    );
    return () => {
      unsubStories();
      unsubPosts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, allowedFeedAuthorIdsKey]);

  useEffect(() => {
    if (!myId) {
      setDemoPendingFriendIds(new Set());
      return;
    }
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(`gg_demo_sent_reqs_${myId}`)
          : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDemoPendingFriendIds(
            new Set(parsed.filter((item): item is string => typeof item === 'string'))
          );
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setDemoPendingFriendIds(new Set());
  }, [myId]);

  useEffect(() => {
    if (!myId) return undefined;
    const unsub = api.subscribeDemoModeConfig(
      (cfg) => setDemoModeEnabled(cfg.demoEnabled),
      () => undefined
    );
    return unsub;
  }, [myId]);

  useEffect(() => {
    if (!myId || !demoModeEnabled) {
      setDemoStories([]);
      setDemoFeedPosts([]);
      setDemoFeedAuthors({});
      setDemoFeedCursor(0);
      setHasMoreDemoFeed(false);
      setLoadingMoreDemoFeed(false);
      setDemoSuggestedPeers([]);
      setInspectedPeer((prev) =>
        prev && (prev.isDemo || isDemoEntityId(prev.id)) ? null : prev
      );
      setActivePeerOverride((prev) =>
        prev && (prev.isDemo || isDemoEntityId(prev.id)) ? null : prev
      );
      setActiveThreadId((prev) => (isDemoThreadId(prev) ? null : prev));
      return;
    }

    const storiesSlice = api.fetchDemoStoriesSlice({
      limit: 12,
      excludeIds: twoWayBlockedIdSet,
      demoEnabled: true,
    });
    const firstPostsPage = api.fetchDemoFeedPostsPage({
      cursorIndex: 0,
      limit: 10,
      excludeIds: twoWayBlockedIdSet,
      demoEnabled: true,
    });
    const suggestedPage = api.fetchDemoProfilesPage({
      offset: 0,
      limit: 24,
      excludeIds: twoWayBlockedIdSet,
      demoEnabled: true,
    });

    const authorMap: Record<string, CustomerChatPeer> = {};
    for (const author of firstPostsPage.authors) {
      authorMap[author.id] = author;
    }
    for (const peer of suggestedPage.items) {
      if (!authorMap[peer.id]) {
        authorMap[peer.id] = peer;
      }
    }

    setDemoStories(storiesSlice);
    setDemoFeedPosts(firstPostsPage.posts);
    setDemoFeedAuthors(authorMap);
    setDemoFeedCursor(firstPostsPage.nextCursor ?? 0);
    setHasMoreDemoFeed(firstPostsPage.hasMore);
    setDemoSuggestedPeers(suggestedPage.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, demoModeEnabled]);

  const handleLoadMoreDemoFeed = useCallback(() => {
    if (!demoModeEnabled || !hasMoreDemoFeed || loadingMoreDemoFeed) return;
    setLoadingMoreDemoFeed(true);
    try {
      const nextPage = api.fetchDemoFeedPostsPage({
        cursorIndex: demoFeedCursor,
        limit: 10,
        excludeIds: twoWayBlockedIdSet,
        demoEnabled: demoModeEnabled,
      });
      setDemoFeedPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const added = nextPage.posts.filter((p) => !seen.has(p.id));
        return [...prev, ...added];
      });
      setDemoFeedAuthors((prev) => {
        const merged = { ...prev };
        for (const author of nextPage.authors) {
          if (!merged[author.id]) {
            merged[author.id] = author;
          }
        }
        return merged;
      });
      setDemoFeedCursor(nextPage.nextCursor ?? demoFeedCursor);
      setHasMoreDemoFeed(nextPage.hasMore);
    } finally {
      setLoadingMoreDemoFeed(false);
    }
  }, [demoModeEnabled, hasMoreDemoFeed, loadingMoreDemoFeed, demoFeedCursor, twoWayBlockedIdSet]);

  const mergedFeedStories = useMemo(() => {
    if (!demoModeEnabled || demoStories.length === 0) return feedStories;
    const filteredDemo = demoStories.filter(
      (s) => !twoWayBlockedIdSet.has(s.authorId)
    );
    return [...feedStories, ...filteredDemo];
  }, [demoModeEnabled, feedStories, demoStories, twoWayBlockedIdSet]);

  const mergedFeedPosts = useMemo(() => {
    if (!demoModeEnabled || demoFeedPosts.length === 0) return feedPosts;
    const filteredDemo = demoFeedPosts.filter(
      (p) => !twoWayBlockedIdSet.has(p.authorId)
    );
    return [...feedPosts, ...filteredDemo].sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
  }, [demoModeEnabled, feedPosts, demoFeedPosts, twoWayBlockedIdSet]);

  const mergedFeedPeersById = useMemo(() => {
    if (!demoModeEnabled) return feedPeersById;
    const map = new Map<string, CustomerChatPeer>(feedPeersById);
    for (const peer of Object.values(demoFeedAuthors)) {
      if (!peer?.id || twoWayBlockedIdSet.has(peer.id) || map.has(peer.id)) {
        continue;
      }
      map.set(peer.id, sanitizePeerForInspect(peer));
    }
    for (const peer of demoSuggestedPeers) {
      if (!peer?.id || twoWayBlockedIdSet.has(peer.id) || map.has(peer.id)) {
        continue;
      }
      map.set(peer.id, sanitizePeerForInspect(peer));
    }
    return map;
  }, [
    demoModeEnabled,
    feedPeersById,
    demoFeedAuthors,
    demoSuggestedPeers,
    twoWayBlockedIdSet,
    sanitizePeerForInspect,
  ]);

  const mergedSuggestedForProfile = useMemo(() => {
    if (!demoModeEnabled || demoSuggestedPeers.length === 0) {
      return feedMatchedPeersList;
    }
    const existingIds = new Set(feedMatchedPeersList.map((p) => p.id));
    const extras = demoSuggestedPeers
      .filter(
        (p) =>
          p?.id &&
          !existingIds.has(p.id) &&
          !twoWayBlockedIdSet.has(p.id)
      )
      .map((p) => sanitizePeerForInspect(p));
    return [...feedMatchedPeersList, ...extras];
  }, [
    demoModeEnabled,
    feedMatchedPeersList,
    demoSuggestedPeers,
    twoWayBlockedIdSet,
    sanitizePeerForInspect,
  ]);

  const feedUnreadBadge = useMemo(() => {
    if (!myId || bottomTab === 'feed') return 0;
    const nowIso = new Date().toISOString();
    let unseen = 0;
    for (const st of feedStories) {
      if (
        st.authorId !== myId &&
        String(st.expiresAt || '') > nowIso &&
        !(st.viewedByIds || []).includes(myId) &&
        (!lastFeedSeenAt || String(st.createdAt || '') > lastFeedSeenAt)
      ) {
        unseen += 1;
      }
    }
    for (const post of feedPosts) {
      if (
        post.authorId !== myId &&
        (!lastFeedSeenAt || String(post.createdAt || '') > lastFeedSeenAt)
      ) {
        unseen += 1;
      }
    }
    const unreadNotifs = ggNotifications.filter((n) => !n.read).length;
    const incomingReqs = incomingConnectionRequests.length;
    return unseen + Math.max(unreadNotifs, incomingReqs);
  }, [
    myId,
    bottomTab,
    feedStories,
    feedPosts,
    lastFeedSeenAt,
    ggNotifications,
    incomingConnectionRequests.length,
  ]);

  const filteredThreads = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allThreads.filter((t) => {
      if (chatFilter === 'unread') {
        const unread = Number(t.unreadCountByUser?.[myId]) || 0;
        if (unread <= 0) return false;
      }
      if (!q) return true;
      const peer = getPeerFromThread(t, myId, directoryById);
      const qDigits = q.replace(/\D/g, '');
      const qCore = extractCoreSubscriberDigits(q);
      return (
        peer.name.toLowerCase().includes(q) ||
        peer.id.toLowerCase().includes(q) ||
        Boolean(peer.ggHandle?.toLowerCase().includes(q)) ||
        Boolean(peer.savedContactName?.toLowerCase().includes(q)) ||
        Boolean(peer.email?.toLowerCase().includes(q)) ||
        Boolean(
          qDigits.length >= 4 &&
            ((peer.phoneTail && peer.phoneTail.includes(qDigits.slice(-4))) ||
              (qCore &&
                (peer.phoneDigitsList || []).some((d) => {
                  const coreD = extractCoreSubscriberDigits(d);
                  return coreD === qCore || coreD.includes(qCore);
                })))
        ) ||
        t.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [allThreads, chatFilter, searchText, myId, directoryById]);

  const friendAndSyncedPeers = useMemo<CustomerChatPeer[]>(() => {
    const map = new Map<string, CustomerChatPeer>();
    for (const p of syncedContacts) {
      if (p.id && p.id !== myId && !twoWayBlockedIdSet.has(p.id)) {
        const live = directoryById.get(p.id);
        map.set(p.id, {
          ...p,
          ...(live || {}),
          savedContactName: p.savedContactName || live?.savedContactName,
        });
      }
    }
    for (const p of matchedRegisteredPhoneContacts) {
      if (p.id && p.id !== myId && !twoWayBlockedIdSet.has(p.id)) {
        map.set(p.id, {
          ...(map.get(p.id) || {}),
          ...p,
          savedContactName: p.savedContactName || map.get(p.id)?.savedContactName,
        });
      }
    }
    for (const p of connectedPeers) {
      if (p.id && p.id !== myId && !twoWayBlockedIdSet.has(p.id)) {
        const existing = map.get(p.id);
        map.set(p.id, {
          ...(existing || {}),
          ...p,
          savedContactName: existing?.savedContactName || p.savedContactName,
        });
      }
    }

    const q = searchText.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    const qCore = extractCoreSubscriberDigits(q);
    const list = Array.from(map.values()).sort((a, b) => {
      const aOnline = isPeerCurrentlyOnline(a, presenceNowMs) ? 1 : 0;
      const bOnline = isPeerCurrentlyOnline(b, presenceNowMs) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return (a.savedContactName || a.name).localeCompare(
        b.savedContactName || b.name
      );
    });

    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        Boolean(p.ggHandle?.toLowerCase().includes(q)) ||
        Boolean(p.savedContactName?.toLowerCase().includes(q)) ||
        Boolean(p.email?.toLowerCase().includes(q)) ||
        Boolean(
          (qDigits.length >= 4 || qCore.length >= 4) &&
            ((p.phoneTail && p.phoneTail.includes(qDigits.slice(-4))) ||
              (p.phoneDigitsList || []).some((d) => {
                const coreD = extractCoreSubscriberDigits(d);
                return (
                  d.includes(qDigits) ||
                  (Boolean(qCore) && (coreD === qCore || coreD.includes(qCore)))
                );
              }))
        )
    );
  }, [
    syncedContacts,
    matchedRegisteredPhoneContacts,
    connectedPeers,
    directoryById,
    myId,
    searchText,
    presenceNowMs,
    twoWayBlockedIdSet,
  ]);

  const filteredUnregisteredContacts = useMemo<SavedPhoneContactEntry[]>(() => {
    const q = searchText.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    const qCore = extractCoreSubscriberDigits(q);
    if (!q) return unregisteredPhoneContacts;
    return unregisteredPhoneContacts.filter((c) => {
      const nameMatch = Boolean(c.name && c.name.toLowerCase().includes(q));
      const phoneMatch = c.phone.toLowerCase().includes(q);
      const rawDigits = c.phone.replace(/\D/g, '');
      const coreC = extractCoreSubscriberDigits(c.phone);
      const digitsMatch =
        (qDigits.length >= 3 && rawDigits.includes(qDigits)) ||
        (qCore.length >= 3 && coreC.includes(qCore));
      return nameMatch || phoneMatch || digitsMatch;
    });
  }, [unregisteredPhoneContacts, searchText]);

  const handleInvitePhoneContact = useCallback(
    async (entry: SavedPhoneContactEntry) => {
      const displayTarget = entry.name ? `${entry.name} (${entry.phone})` : entry.phone;
      const inviteUrl = 'https://message.glamourgalleria.top';
      const inviteMessage = `Chat & call with me on GG MESSAGE: ${inviteUrl}`;

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'Join GG MESSAGE',
            text: inviteMessage,
            url: inviteUrl,
          });
          setChatToast(`Invite shared for ${entry.name || entry.phone}.`);
          return;
        } catch (err) {
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name || '')
              : '';
          if (errName === 'AbortError') return;
        }
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(inviteMessage);
          setChatToast(`Invite link copied for ${displayTarget}.`);
          return;
        }
      } catch {
        // fallback toast below
      }
      setChatToast(`Share ${inviteUrl} with ${displayTarget} to invite them to GG MESSAGE.`);
    },
    []
  );

  const chatTabSearchResults = useMemo<CustomerChatPeer[]>(() => {
    const q = searchText.trim();
    if (!q) return [];
    const threadPeerIds = new Set(
      filteredThreads.map((t) =>
        t.participantAId === myId ? t.participantBId : t.participantAId
      )
    );
    const list = friendAndSyncedPeers.filter(
      (p) => !threadPeerIds.has(p.id) && p.id !== exactPhoneMatchPeer?.id
    );
    return list.sort((a, b) => {
      const aOnline = isPeerCurrentlyOnline(a, presenceNowMs) ? 1 : 0;
      const bOnline = isPeerCurrentlyOnline(b, presenceNowMs) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return (a.savedContactName || a.name).localeCompare(
        b.savedContactName || b.name
      );
    });
  }, [
    searchText,
    filteredThreads,
    myId,
    friendAndSyncedPeers,
    exactPhoneMatchPeer?.id,
    presenceNowMs,
  ]);

  const filteredCalls = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return callHistory;
    return callHistory.filter((c) => {
      const isCaller = c.callerId === myId;
      const peerName = (isCaller ? c.calleeName : c.callerName) || '';
      const peerId = (isCaller ? c.calleeId : c.callerId) || '';
      return (
        peerName.toLowerCase().includes(q) || peerId.toLowerCase().includes(q)
      );
    });
  }, [callHistory, searchText, myId]);

  const totalUnreadCount = useMemo(() => {
    if (!myId) return 0;
    return allThreads.reduce(
      (sum, t) => sum + Math.max(0, Number(t.unreadCountByUser?.[myId]) || 0),
      0
    );
  }, [allThreads, myId]);

  // --- Device Back Button & Swipe-Back Navigation ---
  const hasInboxModalOpen =
    qrModalOpen ||
    Boolean(featurePanelKey) ||
    overflowMenuOpen ||
    showContactFallback ||
    phoneAuthOpen ||
    batterySetupModalOpen ||
    feedOverlayOpen ||
    Boolean(inspectedPeer) ||
    (!activePeer && Boolean(cameraDraftMedia));

  const hasChatModalOpen =
    Boolean(activePeer) &&
    (chatMenuOpen ||
      chatMenuMoreOpen ||
      contactProfileOpen ||
      chatSearchOpen ||
      chatMediaDrawerOpen ||
      chatThemeModalOpen ||
      reportModalOpen ||
      Boolean(cameraDraftMedia));

  const hasNonBaseTab =
    bottomTab !== 'chats' || sidebarTab !== 'chats' || chatFilter !== 'all';

  const currentGgMsgLayer: GgMsgSubLayer = useMemo(() => {
    if (callPhase !== 'idle' && !isCallMinimized) return 'call';
    if (activeIncomingRing) return 'incoming-ring';
    if (lightboxMedia || profilePhotoLightbox) return 'lightbox';
    if (hasChatModalOpen) return 'chat-modal';
    if (activePeer) return 'chat';
    if (hasInboxModalOpen) return 'inbox-modal';
    if (inboxSubView === 'profile') return 'profile';
    if (inboxSubView === 'settings') return 'settings';
    if (inboxSubView === 'new-chat') return 'new-chat';
    if (hasNonBaseTab) return 'tab';
    return 'base';
  }, [
    callPhase,
    isCallMinimized,
    activeIncomingRing,
    lightboxMedia,
    profilePhotoLightbox,
    hasChatModalOpen,
    activePeer,
    hasInboxModalOpen,
    inboxSubView,
    hasNonBaseTab,
  ]);

  const pushedStackRef = useRef<GgMsgHistoryState[]>([]);
  const ignorePopCountRef = useRef(0);
  const ggLayerRef = useRef<GgMsgSubLayer>('base');
  const skipNextPushRef = useRef(false);
  const activeIncomingRingRef = useRef(activeIncomingRing);
  activeIncomingRingRef.current = activeIncomingRing;
  const activePeerRef = useRef(activePeer);
  activePeerRef.current = activePeer;
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;
  const directoryByIdRef = useRef(directoryById);
  directoryByIdRef.current = directoryById;
  const inspectedPeerRef = useRef(inspectedPeer);
  inspectedPeerRef.current = inspectedPeer;
  const featurePanelKeyRef = useRef(featurePanelKey);
  featurePanelKeyRef.current = featurePanelKey;
  const sidebarTabRef = useRef(sidebarTab);
  sidebarTabRef.current = sidebarTab;
  const inboxSubViewRef = useRef(inboxSubView);
  inboxSubViewRef.current = inboxSubView;
  const bottomTabRef = useRef(bottomTab);
  bottomTabRef.current = bottomTab;

  // Auto-dismiss a Chat Head when the user is actively viewing that 1-on-1 chat
  useEffect(() => {
    if (
      bottomTab === 'chats' &&
      activeThreadId &&
      !inspectedPeer &&
      !featurePanelKey
    ) {
      setFloatingChatHeads((prev) =>
        prev.some((h) => h.threadId === activeThreadId)
          ? prev.filter((h) => h.threadId !== activeThreadId)
          : prev
      );
    }
  }, [bottomTab, activeThreadId, inspectedPeer, featurePanelKey]);
  const chatFilterRef = useRef(chatFilter);
  chatFilterRef.current = chatFilter;
  const hasInboxModalRef = useRef(hasInboxModalOpen);
  hasInboxModalRef.current = hasInboxModalOpen;
  const hasChatModalRef = useRef(hasChatModalOpen);
  hasChatModalRef.current = hasChatModalOpen;
  const lightboxMediaRef = useRef(lightboxMedia);
  lightboxMediaRef.current = lightboxMedia;
  const profilePhotoLightboxRef = useRef(profilePhotoLightbox);
  profilePhotoLightboxRef.current = profilePhotoLightbox;

  const buildLayerSnapshot = useCallback(
    (layer: GgMsgSubLayer): GgMsgHistoryState => ({
      ggType: 'gg-message-sub',
      layer,
      sidebarTab,
      inboxSubView,
      bottomTab,
      chatFilter,
      threadId: activeThreadId,
      peer: activePeer,
    }),
    [sidebarTab, inboxSubView, bottomTab, chatFilter, activeThreadId, activePeer]
  );

  useEffect(() => {
    const prevLayer = ggLayerRef.current;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      ggLayerRef.current = currentGgMsgLayer;
      return;
    }

    if (prevLayer === currentGgMsgLayer) return;

    const layerOrder: Record<GgMsgSubLayer, number> = {
      base: 0,
      tab: 1,
      'new-chat': 2,
      settings: 2,
      profile: 3,
      'inbox-modal': 4,
      chat: 5,
      'chat-modal': 6,
      lightbox: 7,
      'incoming-ring': 8,
      call: 9,
    };

    const steppingDeeper =
      layerOrder[currentGgMsgLayer] > layerOrder[prevLayer];

    if (steppingDeeper && currentGgMsgLayer !== 'base') {
      const snap = buildLayerSnapshot(currentGgMsgLayer);
      const stack = pushedStackRef.current;
      const topEntry = stack[stack.length - 1];
      const replacingTransientWithTarget =
        (prevLayer === 'incoming-ring' &&
          currentGgMsgLayer === 'call' &&
          topEntry?.layer === 'incoming-ring') ||
        (prevLayer === 'inbox-modal' &&
          topEntry?.layer === 'inbox-modal' &&
          currentGgMsgLayer === 'chat');

      try {
        if (replacingTransientWithTarget) {
          stack[stack.length - 1] = snap;
          window.history.replaceState(snap, '');
        } else {
          const needsUnderlyingChat =
            (currentGgMsgLayer === 'call' ||
              currentGgMsgLayer === 'lightbox' ||
              currentGgMsgLayer === 'chat-modal' ||
              currentGgMsgLayer === 'incoming-ring') &&
            Boolean(activePeer) &&
            !stack.some((entry) => entry.layer === 'chat');

          if (needsUnderlyingChat) {
            const chatSnap = buildLayerSnapshot('chat');
            stack.push(chatSnap);
            window.history.pushState(chatSnap, '');
          }

          stack.push(snap);
          window.history.pushState(snap, '');
        }
      } catch {
        // ignore history errors
      }
      ggLayerRef.current = currentGgMsgLayer;
      return;
    }

    // Programmatic return from overlay/modal (call ended, QR closed, lightbox closed, etc.)
    const stack = pushedStackRef.current;
    if (stack.length > 0) {
      if (currentGgMsgLayer === 'base') {
        const delta = stack.length;
        stack.length = 0;
        ignorePopCountRef.current += 1;
        ggLayerRef.current = 'base';
        try {
          if (delta === 1) {
            window.history.back();
          } else {
            window.history.go(-delta);
          }
        } catch {
          ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
        }
        return;
      }

      let targetIdx = -1;
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].layer === currentGgMsgLayer) {
          targetIdx = i;
          break;
        }
      }

      if (targetIdx >= 0) {
        const delta = stack.length - 1 - targetIdx;
        if (delta > 0) {
          stack.splice(targetIdx + 1);
          stack[targetIdx] = buildLayerSnapshot(currentGgMsgLayer);
          ignorePopCountRef.current += 1;
          ggLayerRef.current = currentGgMsgLayer;
          try {
            if (delta === 1) {
              window.history.back();
            } else {
              window.history.go(-delta);
            }
          } catch {
            ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
          }
          return;
        }
      } else {
        const targetSnap = buildLayerSnapshot(currentGgMsgLayer);
        stack[stack.length - 1] = targetSnap;
        try {
          window.history.replaceState(targetSnap, '');
        } catch {
          // ignore
        }
      }
    }

    ggLayerRef.current = currentGgMsgLayer;
  }, [currentGgMsgLayer, buildLayerSnapshot, activePeer]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      const state = e.state as
        | GgMsgHistoryState
        | { ggType?: string; portalView?: string }
        | null;

      const prevLayer = ggLayerRef.current;
      if (
        prevLayer === 'base' &&
        pushedStackRef.current.length === 0 &&
        !hasInboxModalRef.current &&
        !hasChatModalRef.current
      ) {
        return;
      }

      if (
        state &&
        state.ggType === 'gg-message-sub' &&
        (state as GgMsgHistoryState).layer === prevLayer
      ) {
        return;
      }

      const stack = pushedStackRef.current;
      if (state && state.ggType === 'gg-message-sub') {
        const sub = state as GgMsgHistoryState;
        let foundIdx = -1;
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (stack[i].layer === sub.layer) {
            foundIdx = i;
            break;
          }
        }
        if (foundIdx >= 0) {
          stack.splice(foundIdx + 1);
        } else {
          stack.pop();
        }
      } else {
        stack.length = 0;
      }

      skipNextPushRef.current = true;

      if (prevLayer === 'incoming-ring' && activeIncomingRingRef.current) {
        void declineIncomingCall(activeIncomingRingRef.current);
      }

      if (prevLayer === 'lightbox') {
        setLightboxMedia(null);
        setProfilePhotoLightbox(null);
      }
      if (prevLayer === 'chat-modal') {
        closeAllChatModals();
      }
      if (prevLayer === 'inbox-modal') {
        closeAllInboxModals();
      }

      if (state && state.ggType === 'gg-message-sub') {
        const sub = state as GgMsgHistoryState;
        ggLayerRef.current = sub.layer;

        if (prevLayer === 'call' && callPhaseRef.current !== 'idle') {
          setIsCallMinimized(true);
        }

        if (sub.layer === 'new-chat') {
          closeAllChatModals();
          closeAllInboxModals();
          setInboxSubView('new-chat');
          setActiveThreadId(null);
          setActivePeerOverride(null);
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        } else if (sub.layer === 'settings') {
          closeAllChatModals();
          closeAllInboxModals();
          setInboxSubView('settings');
          setActiveThreadId(null);
          setActivePeerOverride(null);
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        } else if (sub.layer === 'profile') {
          closeAllChatModals();
          closeAllInboxModals();
          setInboxSubView('profile');
          setActiveThreadId(null);
          setActivePeerOverride(null);
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        } else if (sub.layer === 'tab') {
          closeAllChatModals();
          closeAllInboxModals();
          setInboxSubView('main');
          setBottomTab(sub.bottomTab || 'chats');
          setSidebarTab(sub.sidebarTab || 'chats');
          setChatFilter(sub.chatFilter || 'all');
          setActiveThreadId(null);
          setActivePeerOverride(null);
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        } else if (sub.layer === 'chat') {
          setSidebarTab(sub.sidebarTab || sidebarTabRef.current || 'chats');
          if (
            prevLayer !== 'call' &&
            prevLayer !== 'incoming-ring' &&
            prevLayer !== 'lightbox' &&
            prevLayer !== 'chat-modal'
          ) {
            setActiveThreadId(sub.threadId || null);
            setActivePeerOverride(sub.peer || null);
          }
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        } else if (sub.layer === 'base') {
          closeAllChatModals();
          closeAllInboxModals();
          setInboxSubView('main');
          setBottomTab('chats');
          setSidebarTab('chats');
          setChatFilter('all');
          setActiveThreadId(null);
          setActivePeerOverride(null);
          setLightboxMedia(null);
          setProfilePhotoLightbox(null);
        }
      } else {
        if (prevLayer === 'call' && callPhaseRef.current !== 'idle') {
          setIsCallMinimized(true);
          ggLayerRef.current = activePeerRef.current ? 'chat' : 'base';
          if (activePeerRef.current) {
            const chatSnap: GgMsgHistoryState = {
              ggType: 'gg-message-sub',
              layer: 'chat',
              sidebarTab: sidebarTabRef.current,
              inboxSubView: inboxSubViewRef.current,
              bottomTab: bottomTabRef.current,
              chatFilter: chatFilterRef.current,
              threadId: activeThreadIdRef.current,
              peer: activePeerRef.current,
            };
            stack.push(chatSnap);
            try {
              window.history.pushState(chatSnap, '');
            } catch {
              // ignore
            }
          }
          return;
        }
        if (prevLayer === 'incoming-ring' && activePeerRef.current) {
          ggLayerRef.current = 'chat';
          return;
        }
        if (prevLayer === 'lightbox' && activePeerRef.current) {
          ggLayerRef.current = 'chat';
          return;
        }
        if (prevLayer === 'chat-modal' && activePeerRef.current) {
          ggLayerRef.current = 'chat';
          return;
        }
        ggLayerRef.current = 'base';
        closeAllChatModals();
        closeAllInboxModals();
        setLightboxMedia(null);
        setProfilePhotoLightbox(null);
        setActiveThreadId(null);
        setActivePeerOverride(null);
        setInboxSubView('main');
        setBottomTab('chats');
        setSidebarTab('chats');
        setChatFilter('all');
      }
    };

    window.addEventListener('popstate', handlePopState);
    const unregisterNativeBack = registerNativeBackHandler(() => {
      if (pushedStackRef.current.length > 0) {
        window.history.back();
        return true;
      }
      if (
        ggLayerRef.current !== 'base' ||
        hasInboxModalRef.current ||
        hasChatModalRef.current ||
        lightboxMediaRef.current ||
        profilePhotoLightboxRef.current ||
        Boolean(activePeerRef.current) ||
        inboxSubViewRef.current !== 'main' ||
        bottomTabRef.current !== 'chats' ||
        sidebarTabRef.current !== 'chats' ||
        chatFilterRef.current !== 'all'
      ) {
        closeAllInboxModals();
        closeAllChatModals();
        setLightboxMedia(null);
        setProfilePhotoLightbox(null);
        if (activePeerRef.current) {
          setActiveThreadId(null);
          setActivePeerOverride(null);
        } else if (inboxSubViewRef.current === 'profile') {
          setInboxSubView('settings');
        } else if (inboxSubViewRef.current !== 'main') {
          setInboxSubView('main');
        } else {
          setBottomTab('chats');
          setSidebarTab('chats');
          setChatFilter('all');
        }
        return true;
      }
      return false;
    });

    return () => {
      unregisterNativeBack();
      window.removeEventListener('popstate', handlePopState);
    };
  }, [declineIncomingCall, closeAllInboxModals, closeAllChatModals]);

  const stepBackInsideGgMessage = (fallback: () => void) => {
    if (pushedStackRef.current.length > 0) {
      window.history.back();
      return;
    }
    fallback();
  };

  const peerDisplayName = activeCall
    ? activeCall.callerId === myId
      ? activeCall.calleeName
      : activeCall.callerName
    : activePeer?.name || 'Customer';
  const peerDisplayAvatar = activeCall
    ? activeCall.callerId === myId
      ? activeCall.calleeAvatar
      : activeCall.callerAvatar
    : activePeer?.profilePhotoDataUrl;

  const canPortal = typeof document !== 'undefined';

  const chatWallpaperClass =
    userPrefs.wallpaper === 'pearl'
      ? 'bg-[#FDF9FC]'
      : userPrefs.wallpaper === 'slate'
        ? 'bg-[#e2e8f0]'
        : 'bg-[#efeae2]';

  const activeThreadTheme = activeThreadId
    ? userPrefs.chatThemesByThread[activeThreadId]
    : undefined;

  const effectiveChatBgClass =
    activeThreadTheme?.preset === 'pearl'
      ? 'bg-[#FDF9FC]'
      : activeThreadTheme?.preset === 'slate'
        ? 'bg-[#e2e8f0]'
        : activeThreadTheme?.preset === 'mint'
          ? 'bg-[#ecfdf5]'
          : activeThreadTheme?.preset === 'night'
            ? 'bg-[#0f172a]'
            : chatWallpaperClass;

  const inboxHeaderThemeClass =
    userPrefs.appThemePreset === 'midnight'
      ? 'bg-[#0F172A] text-white border-[#1E293B]'
      : userPrefs.appThemePreset === 'teal'
        ? 'bg-[#F0FDFA] border-[#CCFBF1]'
        : userPrefs.appThemePreset === 'rose'
          ? 'bg-[#FFF5F8] border-[#F6D8E4]'
          : userPrefs.appThemePreset === 'lavender'
            ? 'bg-[#FAF5FF] border-[#E9D5FF]'
            : userPrefs.appThemePreset === 'custom' && userPrefs.appThemeImageUrl
              ? 'bg-white/85 backdrop-blur-xs border-[#F3E4EC]'
              : 'bg-white/95 border-[#F5E1E8]';

  const inboxShellSurfaceClass =
    userPrefs.appThemePreset === 'teal'
      ? 'bg-[#F0FDFA]'
      : userPrefs.appThemePreset === 'rose'
        ? 'bg-gradient-to-b from-[#FFF5F8] via-[#FFFFFF] to-[#FFF2F6]'
        : userPrefs.appThemePreset === 'lavender'
          ? 'bg-[#FAF5FF]'
          : userPrefs.appThemePreset === 'midnight'
            ? 'bg-[#F1F5F9]'
            : 'bg-gradient-to-b from-[#FFF7FA] via-[#FFFFFF] to-[#FFF2F6]';

  const chatTextSizeClass =
    userPrefs.textSize === 'compact'
      ? 'text-xs sm:text-[13px]'
      : userPrefs.textSize === 'large'
        ? 'text-base sm:text-[17px]'
        : 'text-[13.5px] sm:text-sm';

  const isPeerMuted = Boolean(
    activePeer && userPrefs.mutedPeerIds.includes(activePeer.id)
  );
  const isPeerBlockedByMe = Boolean(
    activePeer && myBlockedIdsSet.has(activePeer.id)
  );
  const isPeerBlocked = Boolean(
    activePeer && twoWayBlockedIdSet.has(activePeer.id)
  );
  const activeClearedAtIso = activeThreadId
    ? userPrefs.clearedAtByThread[activeThreadId] || ''
    : '';

  const threadMessagesAfterClear = useMemo(() => {
    if (!activeClearedAtIso) return messages;
    return messages.filter((m) => m.createdAt > activeClearedAtIso);
  }, [messages, activeClearedAtIso]);

  const visibleChatMessages = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q || !chatSearchOpen) return threadMessagesAfterClear;
    return threadMessagesAfterClear.filter((m) =>
      String(m.text || '').toLowerCase().includes(q)
    );
  }, [threadMessagesAfterClear, chatSearchOpen, chatSearchQuery]);

  const sharedChatMedia = useMemo(
    () =>
      threadMessagesAfterClear.filter(
        (m) =>
          Boolean(m.mediaUrl) &&
          m.type !== 'audio' &&
          !(m.type === 'video' && m.callMode === 'audio')
      ),
    [threadMessagesAfterClear]
  );

  const sharedChatAudio = useMemo(
    () =>
      threadMessagesAfterClear.filter(
        (m) =>
          Boolean(m.mediaUrl) &&
          (m.type === 'audio' || (m.type === 'video' && m.callMode === 'audio'))
      ),
    [threadMessagesAfterClear]
  );

  const sharedChatLinks = useMemo(() => {
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const links: Array<{ id: string; url: string; createdAt: string }> = [];
    for (const m of threadMessagesAfterClear) {
      const matches = String(m.text || '').match(urlRegex) || [];
      for (const url of matches) {
        links.push({ id: `${m.id}-${links.length}`, url, createdAt: m.createdAt });
      }
    }
    return links;
  }, [threadMessagesAfterClear]);

  const handleToggleMutePeer = () => {
    if (!activePeer) return;
    const already = userPrefs.mutedPeerIds.includes(activePeer.id);
    const nextMuted = already
      ? userPrefs.mutedPeerIds.filter((id) => id !== activePeer.id)
      : [...userPrefs.mutedPeerIds, activePeer.id];
    handleUpdateUserPrefs({ mutedPeerIds: nextMuted });
    setChatToast(
      already
        ? `Unmuted notifications for ${activePeer.name}.`
        : `Muted notifications for ${activePeer.name}.`
    );
  };

  const handleBlockPeerById = useCallback(
    async (peerId: string, displayName = 'User') => {
      if (!myId || !peerId || peerId === myId) return;
      setBlockingBusyPeerId(peerId);
      setChatError('');
      try {
        const updatedClient = await api.blockGgUser(myId, peerId);
        const nextLocal = Array.from(
          new Set([...(userPrefs.blockedPeerIds || []), peerId])
        );
        handleUpdateUserPrefs({ blockedPeerIds: nextLocal });
        onClientUpdated?.(updatedClient);
        setChatToast(
          `Blocked ${displayName}. Messages, calls, and social updates are blocked both ways.`
        );
      } catch (err) {
        setChatError(formatApiError(err, `Could not block ${displayName}.`));
      } finally {
        setBlockingBusyPeerId(null);
      }
    },
    [myId, userPrefs.blockedPeerIds, handleUpdateUserPrefs, onClientUpdated]
  );

  const handleUnblockPeerById = useCallback(
    async (peerId: string, displayName = 'User') => {
      if (!myId || !peerId) return;
      setBlockingBusyPeerId(peerId);
      setChatError('');
      try {
        const updatedClient = await api.unblockGgUser(myId, peerId);
        const nextLocal = (userPrefs.blockedPeerIds || []).filter(
          (id) => id !== peerId
        );
        handleUpdateUserPrefs({ blockedPeerIds: nextLocal });
        onClientUpdated?.(updatedClient);
        setChatToast(`Unblocked ${displayName}.`);
      } catch (err) {
        setChatError(formatApiError(err, `Could not unblock ${displayName}.`));
      } finally {
        setBlockingBusyPeerId(null);
      }
    },
    [myId, userPrefs.blockedPeerIds, handleUpdateUserPrefs, onClientUpdated]
  );

  const handleToggleBlockPeer = () => {
    if (!activePeer) return;
    if (myBlockedIdsSet.has(activePeer.id)) {
      void handleUnblockPeerById(activePeer.id, activePeer.name);
    } else {
      void handleBlockPeerById(activePeer.id, activePeer.name);
    }
  };

  const handleClearActiveChat = () => {
    if (!activeThreadId) return;
    handleUpdateUserPrefs({
      clearedAtByThread: {
        ...userPrefs.clearedAtByThread,
        [activeThreadId]: new Date().toISOString(),
      },
    });
    setChatToast('Chat cleared from your view.');
  };

  const handleExportActiveChat = () => {
    if (!activePeer) return;
    const lines = threadMessagesAfterClear.map((m) => {
      const who = m.senderId === myId ? loggedInCustomer?.name || 'Me' : activePeer.name;
      const body = [m.text, m.mediaUrl].filter(Boolean).join(' ');
      return `[${formatChatTimestamp(m.createdAt)}] ${who}: ${body}`;
    });
    const content =
      lines.length > 0
        ? lines.join('\n')
        : `GG MESSAGE chat with ${activePeer.name} (no visible messages)`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gg-chat-${activePeer.name.replace(/[^a-z0-9_-]/gi, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setChatToast(`Exported chat with ${activePeer.name}.`);
  };

  const handleAddChatShortcut = async () => {
    if (!activePeer) return;
    const handle = formatGgHandle(activePeer.ggHandle, activePeer.name, activePeer.id);
    const base = 'https://message.glamourgalleria.top';
    const link = `${base}/?gg_chat=${encodeURIComponent(
      activePeer.id
    )}&handle=${encodeURIComponent(handle)}`;
    try {
      await navigator.clipboard.writeText(link);
      setChatToast(`Direct chat shortcut copied for ${handle}.`);
    } catch {
      setChatToast(`Shortcut link: ${link}`);
    }
  };

  const handleUploadChatThemePhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThreadId || !loggedInCustomer) return;
    setChatThemeUploading(true);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 1200, {
        quality: 0.86,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-chat-theme-${Date.now()}.jpg`
      );
      const record = await uploadMediaToCloudinary(compressedFile, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/gg-message/themes',
        relatedEntityType: 'gg_chat',
        relatedEntityId: activeThreadId,
        uploadedByUid: loggedInCustomer.id,
        allowedTypes: ['image'],
      });
      handleUpdateUserPrefs({
        chatThemesByThread: {
          ...userPrefs.chatThemesByThread,
          [activeThreadId]: {
            ...(userPrefs.chatThemesByThread[activeThreadId] || {}),
            imageUrl: record.secureUrl,
          },
        },
      });
      setChatToast('Custom chat wallpaper updated for this conversation.');
    } catch (err) {
      setChatError(formatApiError(err, 'Could not upload chat wallpaper.'));
    } finally {
      setChatThemeUploading(false);
    }
  };

  const handleSubmitPeerReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInCustomer || !activePeer || reportBusy) return;
    setReportBusy(true);
    try {
      await api.submitGgPeerReport({
        reporter: loggedInCustomer,
        peer: activePeer,
        reason: reportReason.trim() || 'Inappropriate behavior or spam',
      });
      setReportModalOpen(false);
      setReportReason('');
      setChatToast(`Report submitted for ${activePeer.name}.`);
    } catch (err) {
      setChatError(formatApiError(err, 'Could not submit report right now.'));
    } finally {
      setReportBusy(false);
    }
  };

  const renderDirectPeerRow = (
    peer: CustomerChatPeer,
    keyPrefix: string
  ) => {
    const presence = formatPeerLastSeen(peer, presenceNowMs);
    const primaryName = peer.savedContactName || peer.name;
    const isSavedPhone = isMatchedSavedPhoneContact(peer);
    const secondaryDetails = [
      peer.savedContactName && peer.savedContactName !== peer.name
        ? peer.name
        : null,
      peer.city && peer.state
        ? `${peer.city}, ${peer.state}`
        : peer.city || peer.state,
      isSavedPhone && !userPrefs.hidePhoneTail && peer.phoneTail
        ? `••••${peer.phoneTail}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const conn = getConnectionForPeer(peer.id);
    const isBusy = connectionBusyPeerId === peer.id;

    return (
      <div
        key={`${keyPrefix}-${peer.id}`}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F8FAFC] transition-colors"
      >
        <button
          type="button"
          onClick={() => void handleOpenDirectChat(peer)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <CustomerAvatar
            photoDataUrl={peer.profilePhotoDataUrl}
            name={primaryName}
            size={44}
            showOnlineDot={presence.online}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-[#111b21] truncate">
                {primaryName}
              </span>
              {peer.kycVerified && <GgVerifiedBlueTick size={14} />}
              {peer.savedContactName && peer.savedContactName !== peer.name && (
                <span className="text-[10px] font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-md px-1.5 py-0.5 truncate shrink-0">
                  Saved Contact
                </span>
              )}
            </div>
            <div className="text-[11px] truncate flex items-center gap-1.5 mt-0.5">
              {presence.online ? (
                <span className="font-semibold text-[#16A34A] inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                  <span>Active now</span>
                </span>
              ) : presence.label ? (
                <span className="text-[#667781] truncate">{presence.label}</span>
              ) : null}
              {secondaryDetails && (
                <span className="text-[#667781] truncate">
                  {presence.label ? `· ${secondaryDetails}` : secondaryDetails}
                </span>
              )}
              {!presence.label && !secondaryDetails && (
                <span className="text-[#667781] truncate">
                  {peer.email || 'Active on GG MESSAGE'}
                </span>
              )}
            </div>
            <div className="text-[10px] font-mono-num text-[#0F4C5C] truncate">
              ID: {peer.id}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!conn ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleSendFriendRequest(peer)}
              title="Send friend request"
              aria-label={`Add ${primaryName} as friend`}
              className="w-9 h-9 rounded-xl border border-[#0F4C5C]/25 bg-[#F0FDFA] text-[#0F4C5C] hover:bg-[#CCFBF1] flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
            </button>
          ) : conn.status === 'pending' && conn.requesterId === myId ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleCancelOrRemoveConnection(conn, primaryName)}
              title="Cancel friend request"
              className="px-2 py-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[10px] font-bold text-[#475569] cursor-pointer"
            >
              Requested
            </button>
          ) : conn.status === 'accepted' ? (
            <button
              type="button"
              onClick={() => setInspectedPeer(sanitizePeerForInspect(peer))}
              title="Friends · View profile"
              aria-label={`View ${primaryName} profile`}
              className="w-9 h-9 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] flex items-center justify-center cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void handleOpenDirectChat(peer)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0F4C5C] px-3 py-1.5 text-[11px] font-bold text-white shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3 h-3" />
            <span>Chat</span>
          </button>
        </div>
      </div>
    );
  };

  const renderInviteContactRow = (
    contact: SavedPhoneContactEntry,
    keyPrefix: string
  ) => (
    <div
      key={`${keyPrefix}-${contact.normalizedKey}`}
      className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 bg-white hover:bg-[#F8FAFC] transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <CustomerAvatar
          name={contact.name || contact.phone}
          size={42}
        />
        <div className="min-w-0 flex-1">
          <div className="text-xs sm:text-sm font-semibold text-[#111b21] truncate">
            {contact.name || contact.phone}
          </div>
          <div className="text-[11px] font-mono-num text-[#667781] truncate">
            {contact.phone} · Not on GG MESSAGE
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void handleInvitePhoneContact(contact)}
        className="inline-flex items-center gap-1 rounded-xl border border-[#0F4C5C]/30 bg-[#F0FDFA] px-3 py-1.5 text-[11px] font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] shrink-0 cursor-pointer"
      >
        <Share2 className="w-3 h-3" />
        <span>Invite</span>
      </button>
    </div>
  );

  const renderExactPhoneMatchCard = (keyPrefix: string) => {
    if (!parsedPhoneSearch.isCompletePhone && exactPhoneSearchStatus === 'idle') {
      return null;
    }

    return (
      <div key={`${keyPrefix}-exact-phone`} className="border-b border-[#E5E7EB]">
        <div className="px-3.5 py-2 bg-[#ECFDF5] text-[11px] font-bold uppercase tracking-wider text-[#047857]">
          {exactPhoneSearchStatus === 'searching'
            ? 'Checking Exact Mobile Number...'
            : exactPhoneMatchPeer
              ? 'Registered Number Found'
              : 'Number Lookup'}
        </div>

        {exactPhoneSearchStatus === 'searching' ? (
          <div className="px-3.5 py-3.5 flex items-center gap-2.5 text-xs text-[#475569] bg-white">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F4C5C] shrink-0" />
            <span>
              Looking up {parsedPhoneSearch.displayPhone || searchText.trim()} on GG MESSAGE...
            </span>
          </div>
        ) : exactPhoneMatchPeer ? (
          <div className="px-3.5 py-3.5 bg-white space-y-2.5">
            {(() => {
              const peer = exactPhoneMatchPeer;
              const matchedSaved = friendAndSyncedPeers.find((p) => p.id === peer.id);
              const resolvedPeer: CustomerChatPeer = matchedSaved
                ? { ...peer, savedContactName: matchedSaved.savedContactName, isSavedContact: true }
                : peer;
              const presence = formatPeerLastSeen(resolvedPeer, presenceNowMs);
              const primaryName = resolvedPeer.savedContactName || resolvedPeer.name;
              const isSavedPhone = Boolean(matchedSaved) || isMatchedSavedPhoneContact(resolvedPeer);
              const conn = getConnectionForPeer(resolvedPeer.id);
              const isBusy = connectionBusyPeerId === resolvedPeer.id;

              return (
                <>
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setInspectedPeer(sanitizePeerForInspect(resolvedPeer))}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <CustomerAvatar
                        photoDataUrl={resolvedPeer.profilePhotoDataUrl}
                        name={primaryName}
                        size={46}
                        showOnlineDot={presence.online}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-sm font-bold text-[#111b21] truncate">
                            {primaryName}
                          </span>
                          {resolvedPeer.kycVerified && (
                            <GgVerifiedBlueTick size={14} />
                          )}
                        </div>
                        <div className="text-[11px] font-mono-num text-[#0F4C5C] truncate">
                          {isSavedPhone
                            ? resolvedPeer.fullPhone || parsedPhoneSearch.displayPhone
                            : formatGgHandle(
                                resolvedPeer.ggHandle,
                                resolvedPeer.name,
                                resolvedPeer.id
                              )}
                        </div>
                        <div className="text-[11px] truncate mt-0.5">
                          {presence.online ? (
                            <span className="font-semibold text-[#16A34A]">
                              Active now
                            </span>
                          ) : (
                            <span className="text-[#667781]">
                              {presence.label || 'On GG MESSAGE'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {!conn ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSendFriendRequest(resolvedPeer)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#0F4C5C]/30 bg-[#F0FDFA] px-2.5 py-1.5 text-[11px] font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Friend</span>
                      </button>
                    ) : conn.status === 'pending' && conn.requesterId === myId ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleCancelOrRemoveConnection(conn, primaryName)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] cursor-pointer shrink-0"
                      >
                        <Clock className="w-3 h-3" />
                        <span>Cancel Req</span>
                      </button>
                    ) : conn.status === 'pending' && conn.receiverId === myId ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleRespondConnection(conn, 'accepted', resolvedPeer)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-[#047857] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 text-[11px] font-bold text-[#047857] shrink-0">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Friends</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenDirectChat(resolvedPeer)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Message</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void startOutgoingCall('audio', resolvedPeer)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0F4C5C]/25 bg-[#F0FDFA] px-3 py-2 text-xs font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>Audio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void startOutgoingCall('video', resolvedPeer)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0F4C5C]/25 bg-[#F0FDFA] px-3 py-2 text-xs font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5 shrink-0" />
                      <span>Video</span>
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          <div className="px-3.5 py-3 bg-white flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#111b21] truncate">
                {parsedPhoneSearch.displayPhone || searchText.trim()}
              </div>
              <div className="text-[11px] text-[#667781]">
                Not registered on GG MESSAGE yet.
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleInvitePhoneContact({
                  phone: parsedPhoneSearch.displayPhone || searchText.trim(),
                  normalizedKey: parsedPhoneSearch.last10 || searchText.trim(),
                })
              }
              className="inline-flex items-center gap-1 rounded-xl border border-[#0F4C5C]/30 bg-[#F0FDFA] px-3 py-1.5 text-[11px] font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] shrink-0 cursor-pointer"
            >
              <Share2 className="w-3 h-3" />
              <span>Invite</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderDirectoryList = (variant: string) => {
    const inviteSlice = filteredUnregisteredContacts.slice(0, 250);
    const hasRegisteredContacts = friendAndSyncedPeers.length > 0;
    const hasInviteContacts = filteredUnregisteredContacts.length > 0;
    const showExactCard =
      parsedPhoneSearch.isCompletePhone || exactPhoneSearchStatus !== 'idle';

    return (
      <div className="divide-y divide-[#F1F5F9]">
        {/* Exact Phone Search Result Card (shown only when user enters a complete phone number) */}
        {showExactCard && renderExactPhoneMatchCard(`${variant}-exact`)}

        {/* Automatic Phone Contact Sync Panel */}
        <div className="p-3.5 bg-[#F8FAFC] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#111b21] flex items-center gap-1.5">
                <Contact className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                <span>Phone Contacts on GG MESSAGE</span>
              </div>
              <p className="text-[11px] text-[#667781] mt-0.5">
                Your saved contacts using GG MESSAGE appear first, followed by contacts you can invite.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={syncingContacts}
                onClick={() => void handleSyncDeviceContacts()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#0c3e4b] disabled:opacity-50 cursor-pointer"
              >
                {syncingContacts ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {isContactPickerSupported ? 'Sync Phone Contacts' : 'Sync Contacts'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowContactFallback((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#111b21] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#0F4C5C]" />
                <span>{showContactFallback ? 'Hide Import' : 'Import / Paste'}</span>
              </button>
            </div>
          </div>

          <input
            ref={contactFileInputRef}
            type="file"
            accept=".vcf,.csv,text/vcard,text/csv,text/plain"
            onChange={(e) => void handleContactFileImport(e)}
            className="sr-only"
          />

          {showContactFallback && (
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#374151]">
                  Import phone contacts (.VCF or .CSV) or enter mobile numbers:
                </span>
                <button
                  type="button"
                  disabled={syncingContacts}
                  onClick={() => contactFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F4C5C]/30 bg-[#F0FDFA] px-2.5 py-1.5 text-[11px] font-bold text-[#0F4C5C] hover:bg-[#CCFBF1] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose .VCF / .CSV</span>
                </button>
              </div>
              <form
                onSubmit={(e) => void handleManualPhoneSync(e)}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={manualPhonesInput}
                  onChange={(e) => setManualPhonesInput(e.target.value)}
                  placeholder="Paste numbers (e.g. 9876543210, +91 9123456789)"
                  className="flex-1 min-w-0 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={syncingContacts || !manualPhonesInput.trim()}
                  className="rounded-xl bg-[#0F4C5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Find Accounts
                </button>
              </form>
            </div>
          )}

          {(contactSyncNotice || contactSyncError) && (
            <div
              className={`rounded-xl border px-3 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 ${
                contactSyncError
                  ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
              }`}
            >
              <span>{contactSyncError || contactSyncNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setContactSyncError('');
                  setContactSyncNotice('');
                }}
                aria-label="Dismiss contact sync message"
                className="cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* 1. Registered Phone Contacts & Connected Friends (Shown FIRST like WhatsApp) */}
        {hasRegisteredContacts && (
          <div>
            <div className="px-3.5 py-2 bg-[#F0FDFA] text-[11px] font-bold uppercase tracking-wider text-[#0F4C5C]">
              Contacts on GG MESSAGE ({friendAndSyncedPeers.length})
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {friendAndSyncedPeers.map((peer) =>
                renderDirectPeerRow(peer, `${variant}-friend`)
              )}
            </div>
          </div>
        )}

        {/* 2. Remaining Phone Contacts Not Yet on GG MESSAGE (With Invite Action) */}
        {hasInviteContacts && (
          <div>
            <div className="px-3.5 py-2 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#54656f]">
              Invite to GG MESSAGE ({filteredUnregisteredContacts.length})
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {inviteSlice.map((contact) =>
                renderInviteContactRow(contact, `${variant}-invite`)
              )}
              {filteredUnregisteredContacts.length > inviteSlice.length && (
                <div className="px-3.5 py-2.5 text-[11px] text-[#667781] bg-[#F8FAFC] text-center">
                  Showing first {inviteSlice.length} contacts — use search above to find any saved contact.
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. Private Empty Guidance State (No Public Directory Exposure) */}
        {!hasRegisteredContacts && !hasInviteContacts && !showExactCard && (
          <div className="p-6 text-center space-y-2.5 bg-white">
            <Users className="w-9 h-9 text-[#94A3B8] mx-auto" />
            <div className="text-xs font-bold text-[#111b21]">
              {searchText.trim()
                ? 'No saved contact matched'
                : 'Your private GG MESSAGE contacts'}
            </div>
            <p className="text-[11px] text-[#667781] max-w-xs mx-auto leading-relaxed">
              {searchText.trim()
                ? 'Type a full 10-digit or country-code mobile number (e.g. +919876543210 or 9876543210) to find and message or call someone directly.'
                : 'Tap Sync Phone Contacts to see saved contacts on GG MESSAGE, or enter an exact mobile number above to message or call.'}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full flex-1 min-h-0 h-full flex flex-col overflow-hidden">
      {/* Hidden quick camera capture / picker input for Screen 1 Camera shortcut */}
      <input
        ref={cameraQuickInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleCameraQuickFile}
        className="sr-only"
      />

      {/* Main GG MESSAGE Shell (Screen 1 Inbox / Screen 2 Menu / Screen 3 Settings / Screen 4 Profile) */}
      <div
        className={`relative flex-1 min-h-0 flex flex-col overflow-hidden ${
          bottomTab === 'tools' ? 'bg-white' : inboxShellSurfaceClass
        }`}
      >
        {bottomTab !== 'tools' &&
          userPrefs.appThemePreset === 'custom' &&
          userPrefs.appThemeImageUrl && (
          <>
            <img
              src={userPrefs.appThemeImageUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-white/80 backdrop-blur-[2px] pointer-events-none"
            />
          </>
        )}

        {chatToast && (
          <div className="relative z-20 mx-3 sm:mx-5 mt-2.5 shrink-0 flex items-center justify-between gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#047857]">
            <span className="truncate">{chatToast}</span>
            <button
              type="button"
              onClick={() => setChatToast('')}
              aria-label="Dismiss notice"
              className="p-0.5 text-[#047857] hover:opacity-75 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {(chatError || callError) && (
          <div className="relative z-20 mx-3 sm:mx-5 mt-2.5 shrink-0 flex items-center justify-between gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs font-medium text-[#BE123C]">
            <span className="flex-1 min-w-0">{callError || chatError}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {callError && lastCallAttemptRef.current && (
                <>
                  {lastCallAttemptRef.current.mode === 'video' && (
                    <button
                      type="button"
                      onClick={() => {
                        const attempt = lastCallAttemptRef.current;
                        if (!attempt) return;
                        setCallError('');
                        void startOutgoingCall('audio', attempt.peer);
                      }}
                      className="rounded-lg border border-[#BE123C]/40 bg-white px-2.5 py-1 text-[11px] font-bold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
                    >
                      Audio Call
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const attempt = lastCallAttemptRef.current;
                      if (!attempt) return;
                      setCallError('');
                      void startOutgoingCall(attempt.mode, attempt.peer);
                    }}
                    className="rounded-lg bg-[#BE123C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#9F1239] cursor-pointer"
                  >
                    Retry
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setChatError('');
                  setCallError('');
                }}
                aria-label="Dismiss alert"
                className="p-0.5 text-[#BE123C] hover:opacity-75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!loggedInCustomer && isRestoringSession ? (
          <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-[#F0F7F8]">
            <img
              src="/gg-message-logo.png"
              alt="GG MESSAGE"
              width={72}
              height={72}
              className="w-[72px] h-[72px] rounded-[20px] object-cover shadow-md"
            />
            <div className="w-8 h-8 rounded-full border-[3px] border-[#0F4C5C]/20 border-t-[#0F4C5C] animate-spin" />
            <div className="text-sm font-bold text-[#0F4C5C]">GG MESSAGE</div>
          </div>
        ) : !loggedInCustomer ? (
          /* Sign In / Register Above Google Sign-In Gate */
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-4">
            <img
              src="/gg-message-logo.png"
              alt="GG MESSAGE"
              className="w-24 h-24 rounded-full object-cover shadow-md border border-[#0F4C5C]/20 bg-white"
            />
            <div className="space-y-1.5 max-w-md">
              <h2 className="font-display-serif text-xl sm:text-2xl font-bold text-[#111b21]">
                Sign in to use GG MESSAGE
              </h2>
              <p className="text-xs sm:text-sm text-[#54656f] leading-relaxed">
                Sign in with your mobile number or Continue with Google to chat with compressed photos &amp; videos and make voice or video calls.
              </p>
            </div>
            <div className="flex flex-col items-center gap-3 w-full max-w-sm">
              {phoneAuthOpen ? (
                <GgPhoneAuthFlow
                  accent="teal"
                  autoDetectSim
                  onAuthenticated={(client) => {
                    setPhoneAuthOpen(false);
                    onPhoneAuthSuccess?.(client);
                  }}
                  onBack={() => setPhoneAuthOpen(false)}
                />
              ) : (
                <button
                  type="button"
                  disabled={googleSigningIn}
                  onClick={() => {
                    setChatError('');
                    setPhoneAuthOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C5C] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
                >
                  <Phone className="w-4 h-4" />
                  <span>Sign In / Register</span>
                </button>
              )}

              <div className="w-full flex items-center gap-3">
                <div className="flex-1 border-t border-[#E5E7EB]" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667781]">
                  or
                </span>
                <div className="flex-1 border-t border-[#E5E7EB]" />
              </div>

              <button
                type="button"
                disabled={googleSigningIn}
                onClick={() => {
                  if (!onGoogleSignIn) {
                    onRequestSignIn();
                    return;
                  }
                  setChatError('');
                  setGoogleSigningIn(true);
                  void Promise.resolve(onGoogleSignIn())
                    .catch((err) => {
                      const code =
                        err && typeof err === 'object' && 'code' in err
                          ? String((err as { code?: unknown }).code || '')
                          : '';
                      if (
                        code === 'auth/popup-closed-by-user' ||
                        code === 'auth/cancelled-popup-request'
                      ) {
                        setChatError('Google sign-in was cancelled. Please try again.');
                      } else {
                        setChatError(
                          formatApiError(
                            err,
                            'Could not complete Google Sign-In. Please try again.'
                          )
                        );
                      }
                    })
                    .finally(() => setGoogleSigningIn(false));
                }}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-[#D1D5DB] bg-white px-5 py-2.5 text-sm font-bold text-[#111b21] shadow-xs hover:border-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {googleSigningIn
                    ? 'Signing in with Google...'
                    : 'Continue with Google'}
                </span>
              </button>

              <button
                type="button"
                disabled={googleSigningIn}
                onClick={onRequestSignIn}
                className="pt-1 text-xs font-semibold text-[#0F4C5C] hover:underline cursor-pointer disabled:opacity-60"
              >
                Use +91 Mobile + Password / Recovery
              </button>

              {standaloneMode && (
                <a
                  href={storefrontUrl}
                  className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-semibold text-[#54656f] hover:text-[#0F4C5C] hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Visit Glamour Galleria Shop</span>
                </a>
              )}
            </div>
          </div>
        ) : inboxSubView === 'settings' ? (
          /* SCREEN 3: FULL SETTINGS SCREEN */
          <GgSettingsScreen
            customer={loggedInCustomer}
            soundsMuted={soundsMuted}
            notifPermission={notifPermission}
            prefs={userPrefs}
            starredCount={starredMessages.length}
            connectedCount={connectedPeers.length}
            onBack={() =>
              stepBackInsideGgMessage(() => setInboxSubView('main'))
            }
            onOpenCustomerProfile={() => setInboxSubView('profile')}
            onOpenQrCard={() => {
              setQrModalTab('my-code');
              setQrModalOpen(true);
            }}
            onOpenQrScanner={() => {
              setQrModalTab('scan-code');
              setQrModalOpen(true);
            }}
            onSelectSection={handleSelectSettingsSection}
          />
        ) : inboxSubView === 'profile' ? (
          /* SCREEN 4: CUSTOMER PROFILE VIEW (KEYED BY customerId) */
          <GgCustomerProfileScreen
            key={loggedInCustomer.id}
            customer={loggedInCustomer}
            connectedPeers={connectedPeers}
            incomingRequests={incomingConnectionRequests}
            directoryById={directoryById}
            busyPeerId={connectionBusyPeerId}
            onBack={() =>
              stepBackInsideGgMessage(() => setInboxSubView('settings'))
            }
            onClientUpdated={onClientUpdated}
            onOpenPeerChat={(peer) => {
              void handleOpenDirectChat(peer);
            }}
            onStartPeerCall={(peer, mode) =>
              void startOutgoingCall(mode, peer)
            }
            onRespondConnection={(conn, decision, peer) =>
              void handleRespondConnection(conn, decision, peer)
            }
            onOpenDirectory={() => setInboxSubView('new-chat')}
            onOpenQrCard={() => {
              setQrModalTab('my-code');
              setQrModalOpen(true);
            }}
            onOpenQrScanner={() => {
              setQrModalTab('scan-code');
              setQrModalOpen(true);
            }}
            onOpenStoreOrders={onOpenProfile}
            onSignOut={handleGgSignOut}
          />
        ) : inboxSubView === 'new-chat' ? (
          /* NEW CHAT / FIND REGISTERED CUSTOMERS SCREEN */
          <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
            <header className="shrink-0 h-14 px-2 sm:px-4 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    stepBackInsideGgMessage(() => setInboxSubView('main'))
                  }
                  aria-label="Back to chats"
                  className="w-11 h-11 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#111b21] cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#111b21] truncate">
                    Select contact
                  </h2>
                  <p className="text-[11px] text-[#667781] truncate">
                    {friendAndSyncedPeers.length} on GG MESSAGE
                    {unregisteredPhoneContacts.length > 0
                      ? ` · ${unregisteredPhoneContacts.length} inviteable`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadDirectory(searchText)}
                disabled={directoryLoading}
                aria-label="Refresh contacts"
                className="w-11 h-11 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${directoryLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </header>

            <div className="shrink-0 px-3.5 py-2.5 border-b border-[#F1F5F9] bg-[#F8FAFC]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#667781] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search saved contacts or enter exact phone (+91/10-digit)..."
                  className="w-full rounded-full border border-[#D1D5DB] bg-white pl-10 pr-9 py-2 text-xs text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:outline-none"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667781] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {renderDirectoryList('new-chat')}
            </div>
          </div>
        ) : (
          /* SCREEN 1: WHATSAPP-STYLE INBOX & 4-TAB NAVIGATION */
          <div
            className={`relative z-10 flex-1 min-h-0 grid grid-cols-1 ${
              bottomTab === 'tools' ? '' : 'md:grid-cols-[390px_1fr]'
            } overflow-hidden`}
          >
            {/* Screen 1 Left / Mobile Full-Screen Inbox */}
            <section
              className={`relative flex flex-col h-full min-h-0 overflow-hidden ${
                bottomTab === 'tools'
                  ? 'bg-white'
                  : `border-r border-[#E5E7EB] ${
                      userPrefs.appThemePreset === 'custom' && userPrefs.appThemeImageUrl
                        ? 'bg-white/75'
                        : 'bg-transparent'
                    }`
              }`}
            >
              {/* Screen 1 Top Header (Chat / Calls): Vibrant Blue GG MESSAGE + Camera + ⋮ Menu */}
              {(bottomTab === 'chats' || bottomTab === 'calls') && (
                <>
                  <header
                    className={`relative shrink-0 h-14 px-4 border-b flex items-center justify-between gap-2 ${inboxHeaderThemeClass}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <h1
                        className={`text-[21px] font-extrabold tracking-tight truncate leading-none ${
                          userPrefs.appThemePreset === 'midnight'
                            ? 'text-white'
                            : 'text-[#1877F2]'
                        }`}
                      >
                        GG MESSAGE
                      </h1>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {standaloneMode && <PWAInstallButton variant="header-chip" />}
                      <button
                        type="button"
                        onClick={() => cameraQuickInputRef.current?.click()}
                        aria-label="Camera media shortcut"
                        title="Send photo or video"
                        className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                          userPrefs.appThemePreset === 'midnight'
                            ? 'text-white hover:bg-white/15'
                            : 'text-[#111827] hover:bg-[#FFF0F5]'
                        }`}
                      >
                        <Camera className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOverflowMenuOpen((prev) => !prev)}
                        aria-label="More options"
                        aria-expanded={overflowMenuOpen}
                        aria-haspopup="menu"
                        title="Menu"
                        className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                          userPrefs.appThemePreset === 'midnight'
                            ? 'text-white hover:bg-white/15'
                            : 'text-[#111827] hover:bg-[#FFF0F5]'
                        }`}
                      >
                        <MoreVertical className="w-5 h-5" />
                      </button>
                    </div>

                    {/* SCREEN 2: THREE-DOT OVERFLOW MENU */}
                    <GgOverflowMenu
                      open={overflowMenuOpen}
                      onClose={() => setOverflowMenuOpen(false)}
                      onSelect={handleOverflowAction}
                    />
                  </header>

                  {/* Search Bar (Chats / Calls) */}
                  <div className="shrink-0 px-3.5 py-2.5 bg-white/85">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder={
                          bottomTab === 'calls'
                            ? 'Search calls or contact...'
                            : 'Search...'
                        }
                        className="w-full rounded-full border border-[#EFE6EB] bg-[#F5F2F4] pl-10 pr-9 py-2.5 text-[13px] text-[#111827] placeholder:text-[#64748B] focus:border-[#EC5A87] focus:bg-white focus:outline-none"
                      />
                      {searchText && (
                        <button
                          type="button"
                          onClick={() => setSearchText('')}
                          aria-label="Clear search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Scrollable Main Content */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                {bottomTab === 'chats' && (
                  <div>
                    {isAndroidNativeBridgeAvailable() &&
                      !batteryOptIgnored &&
                      !batteryBannerDismissed && (
                        <div className="mx-3.5 mt-2.5 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#0F4C5C]">
                          <span className="font-semibold leading-snug">
                            Allow unrestricted background access so calls &amp; messages ring even when closed.
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                requestIgnoreBatteryOptimization();
                                window.setTimeout(() => {
                                  setBatteryOptIgnored(isBatteryOptimizationIgnored());
                                }, 800);
                              }}
                              className="rounded-lg bg-[#0F4C5C] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Allow
                            </button>
                            <button
                              type="button"
                              onClick={() => setBatteryBannerDismissed(true)}
                              aria-label="Dismiss background notice"
                              className="p-1 text-[#0F4C5C] hover:opacity-75 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    {/* All / Unread filter row */}
                    {(totalUnreadCount > 0 || chatFilter === 'unread') && (
                      <div className="px-4 pt-1 pb-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setChatFilter('all')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            chatFilter === 'all'
                              ? 'bg-[#FCE7F3] text-[#BE185D]'
                              : 'bg-[#F5F2F4] text-[#64748B] hover:bg-[#FCE7F3]/50'
                          }`}
                        >
                          All ({allThreads.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setChatFilter('unread')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            chatFilter === 'unread'
                              ? 'bg-[#FCE7F3] text-[#BE185D]'
                              : 'bg-[#F5F2F4] text-[#64748B] hover:bg-[#FCE7F3]/50'
                          }`}
                        >
                          Unread ({totalUnreadCount})
                        </button>
                      </div>
                    )}

                    {threadsLoading && filteredThreads.length === 0 && !searchText.trim() ? (
                      <div className="p-8 text-center text-xs text-[#64748B]">
                        Loading conversations...
                      </div>
                    ) : filteredThreads.length === 0 && !searchText.trim() ? (
                      <div className="p-8 text-center space-y-3">
                        <MessageSquare className="w-10 h-10 text-[#EC5A87]/60 mx-auto" />
                        <div className="text-sm font-bold text-[#111827]">
                          {chatFilter === 'unread'
                            ? 'No unread conversations'
                            : 'No conversations yet'}
                        </div>
                        <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                          Search by phone number, Gmail, or name above, or tap + to pick from your synced contacts and start chatting immediately.
                        </p>
                        <button
                          type="button"
                          onClick={() => setInboxSubView('new-chat')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#EC5A87] px-4 py-2 text-xs font-bold text-white hover:bg-[#db4876] cursor-pointer"
                        >
                          <MessageSquarePlus className="w-4 h-4" />
                          <span>Start New Chat</span>
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#F6EBF0] pb-24">
                        {filteredThreads.map((thread) => {
                          const peer = getPeerFromThread(
                            thread,
                            myId,
                            directoryById
                          );
                          const peerOnline = isPeerCurrentlyOnline(
                            peer,
                            presenceNowMs
                          );
                          const peerTyping = isPeerTypingInThread(
                            thread,
                            peer.id,
                            typingNowMs
                          );
                          const isSelected = activeThreadId === thread.id;
                          const unread =
                            Number(thread.unreadCountByUser?.[myId]) || 0;
                          const rawLastText = String(thread.lastMessageText || '').trim();
                          const isDeletedLast =
                            rawLastText === 'Message deleted' ||
                            rawLastText === 'This message was deleted';
                          const isCallLast = thread.lastMessageType === 'call';
                          const isVideoCallLast =
                            isCallLast && /video/i.test(rawLastText);
                          const isOutLast = thread.lastSenderId === myId;
                          const openThread = () => {
                            void unlockGgAudio();
                            playGgMessageTapSound();
                            setActiveThreadId(thread.id);
                            setActivePeerOverride(peer);
                          };
                          const openPeerFullProfile = (e: React.SyntheticEvent) => {
                            e.stopPropagation();
                            setInspectedPeer(sanitizePeerForInspect(peer));
                          };
                          return (
                            <div
                              key={thread.id}
                              role="button"
                              tabIndex={0}
                              onClick={openThread}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openThread();
                                }
                              }}
                              className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#FFF0F5]'
                                  : 'hover:bg-[#FFF8FA]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={openPeerFullProfile}
                                aria-label={`View ${peer.savedContactName || peer.name} profile`}
                                title={`View ${peer.savedContactName || peer.name} profile`}
                                className="shrink-0 rounded-full cursor-pointer"
                              >
                                <CustomerAvatar
                                  photoDataUrl={peer.profilePhotoDataUrl}
                                  name={peer.savedContactName || peer.name}
                                  size={48}
                                  showOnlineDot={peerOnline}
                                />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={openPeerFullProfile}
                                    className="flex items-center gap-1 min-w-0 text-left hover:underline cursor-pointer"
                                  >
                                    <span className="text-[14px] font-bold text-[#111827] truncate">
                                      {peer.savedContactName || peer.name}
                                    </span>
                                    {peer.kycVerified && (
                                      <GgVerifiedBlueTick size={13} />
                                    )}
                                  </button>
                                  <span
                                    className={`text-[11px] font-mono-num shrink-0 ${
                                      unread > 0
                                        ? 'font-bold text-[#E14D7C]'
                                        : 'text-[#64748B]'
                                    }`}
                                  >
                                    {thread.updatedAt
                                      ? formatChatListTimestamp(thread.updatedAt)
                                      : ''}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                  {peerTyping ? (
                                    <span className="text-xs font-semibold text-[#16A34A] truncate">
                                      Typing...
                                    </span>
                                  ) : isDeletedLast ? (
                                    <span className="inline-flex items-center gap-1 text-xs italic text-[#64748B] truncate">
                                      <Ban className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                                      <span className="truncate">This message was deleted</span>
                                    </span>
                                  ) : isCallLast ? (
                                    <span className="inline-flex items-center gap-1 text-xs text-[#475569] truncate">
                                      {isVideoCallLast ? (
                                        <Video className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                                      ) : isOutLast ? (
                                        <PhoneOutgoing className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                                      ) : (
                                        <PhoneIncoming className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                                      )}
                                      <span className="truncate">
                                        {isVideoCallLast ? 'Video call' : 'Voice call'}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-xs text-[#64748B] truncate">
                                      {rawLastText || 'Say hello...'}
                                    </span>
                                  )}
                                  {unread > 0 && (
                                    <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#E14D7C] text-white text-[10px] font-mono-num font-bold flex items-center justify-center shrink-0">
                                      {unread}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {searchText.trim() && (
                          <div>
                            {(parsedPhoneSearch.isCompletePhone ||
                              exactPhoneSearchStatus !== 'idle') &&
                              renderExactPhoneMatchCard('chats-exact')}

                            {(chatTabSearchResults.length > 0 ||
                              (!parsedPhoneSearch.isCompletePhone &&
                                filteredThreads.length === 0 &&
                                filteredUnregisteredContacts.length === 0)) && (
                              <div>
                                <div className="px-3.5 py-2 bg-[#FFF0F5] text-[11px] font-bold uppercase tracking-wider text-[#BE185D]">
                                  Matching Saved Contacts ({chatTabSearchResults.length})
                                </div>
                                {chatTabSearchResults.length === 0 ? (
                                  <div className="p-6 text-center text-xs text-[#667781]">
                                    No saved contact matched &ldquo;{searchText.trim()}&rdquo;. Enter an exact full mobile number (+91 or 10 digits) to find someone directly.
                                  </div>
                                ) : (
                                  <div className="divide-y divide-[#F1F5F9]">
                                    {chatTabSearchResults.map((peer) =>
                                      renderDirectPeerRow(peer, 'chats-search')
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {filteredUnregisteredContacts.length > 0 && (
                              <div>
                                <div className="px-3.5 py-2 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#54656f]">
                                  Invite Phone Contacts ({filteredUnregisteredContacts.length})
                                </div>
                                <div className="divide-y divide-[#F1F5F9]">
                                  {filteredUnregisteredContacts
                                    .slice(0, 50)
                                    .map((contact) =>
                                      renderInviteContactRow(contact, 'chats-invite')
                                    )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {bottomTab === 'calls' && (
                  <div className="divide-y divide-[#F1F5F9]">
                    {filteredCalls.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <Phone className="w-9 h-9 text-[#94A3B8] mx-auto" />
                        <div className="text-sm font-bold text-[#111b21]">
                          No recent calls
                        </div>
                        <p className="text-xs text-[#667781]">
                          Place an audio or video call with any connected customer below.
                        </p>
                      </div>
                    ) : (
                      filteredCalls.map((call) => {
                        const isOut = call.callerId === myId;
                        const peerId = isOut ? call.calleeId : call.callerId;
                        const peerName = isOut
                          ? call.calleeName
                          : call.callerName;
                        const peerAvatar = isOut
                          ? call.calleeAvatar
                          : call.callerAvatar;
                        const peerObj: CustomerChatPeer =
                          directoryById.get(peerId) || {
                            id: peerId,
                            name: peerName,
                            profilePhotoDataUrl: peerAvatar,
                          };
                        const isMissed =
                          call.status === 'missed' || call.status === 'rejected';
                        return (
                          <div
                            key={call.id}
                            className="px-3.5 py-3 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <CustomerAvatar
                                photoDataUrl={peerObj.profilePhotoDataUrl}
                                name={peerObj.name}
                                size={44}
                              />
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-bold truncate flex items-center gap-1 ${
                                    isMissed ? 'text-[#BE123C]' : 'text-[#111b21]'
                                  }`}
                                >
                                  <span className="truncate">{peerObj.name}</span>
                                  {peerObj.kycVerified && (
                                    <GgVerifiedBlueTick size={12} />
                                  )}
                                </div>
                                <div className="text-xs text-[#667781] flex items-center gap-1 mt-0.5 truncate">
                                  {isMissed ? (
                                    <PhoneMissed className="w-3.5 h-3.5 text-[#BE123C] shrink-0" />
                                  ) : (
                                    <PhoneIncoming className="w-3.5 h-3.5 text-[#E14D7C] shrink-0" />
                                  )}
                                  <span className="truncate">
                                    {isOut ? 'Outgoing' : 'Incoming'}{' '}
                                    {call.mode} ·{' '}
                                    {formatChatListTimestamp(call.createdAt)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void startOutgoingCall('audio', peerObj)
                                }
                                aria-label={`Audio call ${peerObj.name}`}
                                className="w-10 h-10 rounded-full hover:bg-[#FFF0F5] text-[#E14D7C] flex items-center justify-center cursor-pointer"
                              >
                                <Phone className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void startOutgoingCall('video', peerObj)
                                }
                                aria-label={`Video call ${peerObj.name}`}
                                className="w-10 h-10 rounded-full hover:bg-[#FFF0F5] text-[#E14D7C] flex items-center justify-center cursor-pointer"
                              >
                                <Video className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {connectedPeers.length > 0 && (
                      <div className="p-3.5 bg-[#FFF7FA] space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#9D174D]">
                          Quick Call Connected Contacts
                        </div>
                        <div className="space-y-1.5">
                          {connectedPeers.map((peer) => (
                            <div
                              key={`quick-call-${peer.id}`}
                              className="rounded-xl border border-[#F3E4EC] bg-white px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <CustomerAvatar
                                  photoDataUrl={peer.profilePhotoDataUrl}
                                  name={peer.name}
                                  size={34}
                                />
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs font-bold text-[#111b21] truncate">
                                    {peer.name}
                                  </span>
                                  {peer.kycVerified && (
                                    <GgVerifiedBlueTick size={12} />
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void startOutgoingCall('audio', peer)
                                  }
                                  aria-label={`Audio call ${peer.name}`}
                                  className="w-9 h-9 rounded-full hover:bg-[#F0FDFA] text-[#0F4C5C] flex items-center justify-center cursor-pointer"
                                >
                                  <Phone className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void startOutgoingCall('video', peer)
                                  }
                                  aria-label={`Video call ${peer.name}`}
                                  className="w-9 h-9 rounded-full hover:bg-[#F0FDFA] text-[#0F4C5C] flex items-center justify-center cursor-pointer"
                                >
                                  <Video className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {bottomTab === 'feed' && (
                  <GgFeedSection
                    loggedInCustomer={loggedInCustomer}
                    stories={mergedFeedStories}
                    posts={mergedFeedPosts}
                    peersById={mergedFeedPeersById}
                    matchedContactsList={feedMatchedPeersList}
                    suggestedPeers={demoModeEnabled ? demoSuggestedPeers : []}
                    demoPendingFriendIds={demoPendingFriendIds}
                    onCancelDemoFriendRequest={handleCancelDemoFriendRequest}
                    hasMorePosts={demoModeEnabled && hasMoreDemoFeed}
                    loadingMorePosts={loadingMoreDemoFeed}
                    onLoadMorePosts={handleLoadMoreDemoFeed}
                    connections={connections}
                    notifications={ggNotifications}
                    blockedIds={twoWayBlockedIdSet}
                    acceptedFriendIds={acceptedFriendIds}
                    savedContactIds={savedContactPeerIds}
                    busyPeerId={connectionBusyPeerId}
                    exactPhoneSearchStatus={exactPhoneSearchStatus}
                    exactPhoneMatchPeer={exactPhoneMatchPeer}
                    remoteSearchPeers={remoteFeedSearchPeers}
                    remoteSearchLoading={remoteFeedSearchLoading}
                    searchText={searchText}
                    onSearchTextChange={setSearchText}
                    totalChatUnreadCount={totalUnreadCount}
                    onSwitchToChats={() => setBottomTab('chats')}
                    onOpenGroups={() => setFeaturePanelKey('communities')}
                    onOpenOverflowMenu={() => setOverflowMenuOpen((prev) => !prev)}
                    addStoryTriggerNonce={profileAddStoryNonce}
                    activeSubTab={feedSubTab}
                    onSubTabChange={setFeedSubTab}
                    closeOverlaysSignal={feedOverlaysCloseSignal}
                    onOverlayOpenChange={setFeedOverlayOpen}
                    onOpenContactsDirectory={() => setInboxSubView('new-chat')}
                    onOpenPeerChat={(peer) => void handleOpenDirectChat(peer)}
                    onStartPeerCall={(peer, mode) =>
                      void startOutgoingCall(mode, peer)
                    }
                    onInspectPeerProfile={(peer) =>
                      setInspectedPeer(sanitizePeerForInspect(peer))
                    }
                    onSendFriendRequest={(peer) =>
                      void handleSendFriendRequest(peer)
                    }
                    onRespondFriendRequest={(conn, decision, peer) =>
                      void handleRespondConnection(conn, decision, peer)
                    }
                    onCancelOrRemoveFriend={(conn, peerName) =>
                      void handleCancelOrRemoveConnection(conn, peerName)
                    }
                    onOpenMediaLightbox={(media) =>
                      setLightboxMedia({
                        url: media.url,
                        type: media.type,
                      })
                    }
                    onToast={(msg) => setChatToast(msg)}
                  />
                )}

                {bottomTab === 'tools' && (
                  <div className="w-full bg-white pb-10 space-y-3.5">
                    <GgToolsProfileHub
                      key={`tools-hub-${loggedInCustomer.id}`}
                      customer={loggedInCustomer}
                      posts={mergedFeedPosts}
                      friendsCount={connectedPeers.length}
                      peersById={mergedFeedPeersById}
                      connections={connections}
                      acceptedFriendPeers={connectedPeers.map(sanitizePeerForInspect)}
                      suggestedContacts={mergedSuggestedForProfile}
                      demoPendingFriendIds={demoPendingFriendIds}
                      onCancelDemoFriendRequest={handleCancelDemoFriendRequest}
                      busyPeerId={connectionBusyPeerId}
                      blockedIds={twoWayBlockedIdSet}
                      onClientUpdated={onClientUpdated}
                      onBackToChats={() => setBottomTab('chats')}
                      onStartAddStory={() => {
                        setBottomTab('feed');
                        setFeedSubTab('feed');
                        setProfileAddStoryNonce((n) => n + 1);
                      }}
                      onSendFriendRequest={(peer) =>
                        void handleSendFriendRequest(peer)
                      }
                      onOpenQrCard={() => {
                        setQrModalTab('my-code');
                        setQrModalOpen(true);
                      }}
                      onOpenQrScanner={() => {
                        setQrModalTab('scan-code');
                        setQrModalOpen(true);
                      }}
                      onOpenStoreOrders={onOpenProfile}
                      onOpenFriendsTab={() => {
                        setBottomTab('feed');
                        setFeedSubTab('friends');
                      }}
                      onInspectPeerProfile={(peer) =>
                        setInspectedPeer(sanitizePeerForInspect(peer))
                      }
                      onRespondFriendRequest={(conn, decision, peer) =>
                        void handleRespondConnection(conn, decision, peer)
                      }
                      onCancelOrRemoveFriend={(conn, label) =>
                        void handleCancelOrRemoveConnection(conn, label || 'Friend')
                      }
                      onOpenPeerChat={(peer) => void handleOpenDirectChat(peer)}
                      onOpenPrivacySettings={() => setFeaturePanelKey('privacy')}
                      onOpenAppSettings={() => setInboxSubView('settings')}
                      onOpenMediaLightbox={(media) =>
                        setLightboxMedia({
                          url: media.url,
                          type: media.type,
                        })
                      }
                      onToast={(msg) => setChatToast(msg)}
                      closeOverlaysSignal={feedOverlaysCloseSignal}
                    />

                    {/* Quick Tools Grid */}
                    <div className="border-t-8 border-[#F5F2F4] pt-4 px-4 sm:px-5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setFeaturePanelKey('theme')}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        <Palette className="w-5 h-5 text-[#E14D7C]" />
                        <div className="text-xs font-bold text-[#111827]">
                          Personal Theme
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Customize background
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleSoundsMuted}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        {soundsMuted ? (
                          <VolumeX className="w-5 h-5 text-[#BE123C]" />
                        ) : (
                          <Volume2 className="w-5 h-5 text-[#E14D7C]" />
                        )}
                        <div className="text-xs font-bold text-[#111827]">
                          {soundsMuted ? 'Sounds Muted' : 'Sounds On'}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Tap to {soundsMuted ? 'unmute' : 'mute'}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFeaturePanelKey('starred')}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        <Star className="w-5 h-5 text-[#E14D7C]" />
                        <div className="text-xs font-bold text-[#111827]">
                          Starred ({starredMessages.length})
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Saved messages
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFeaturePanelKey('linked-devices')}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        <Laptop className="w-5 h-5 text-[#E14D7C]" />
                        <div className="text-xs font-bold text-[#111827]">
                          Linked Devices
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Install app / sessions
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFeaturePanelKey('notifications')}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        <Bell className="w-5 h-5 text-[#E14D7C]" />
                        <div className="text-xs font-bold text-[#111827]">
                          Notifications
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Call &amp; message alerts
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInboxSubView('settings')}
                        className="min-h-[68px] rounded-2xl border border-[#F3E4EC] bg-white p-3.5 text-left hover:bg-[#FFF5F8] space-y-1 cursor-pointer"
                      >
                        <Settings className="w-5 h-5 text-[#E14D7C]" />
                        <div className="text-xs font-bold text-[#111827]">
                          Settings
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Privacy, chats &amp; more
                        </div>
                      </button>
                    </div>

                    {notifPermission === 'default' && (
                      <div className="px-3.5 sm:px-4">
                        <button
                          type="button"
                          onClick={() =>
                            void requestGgNotificationPermission().then(
                              setNotifPermission
                            )
                          }
                          className="w-full min-h-[44px] rounded-xl border border-[#F4DCE6] bg-[#FFF0F5] px-4 py-2.5 text-xs font-bold text-[#BE185D] flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Bell className="w-4 h-4" />
                          <span>Enable Browser Incoming Call Alerts</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Floating New-Chat Pink '+' Button (Chats tab) */}
              {bottomTab === 'chats' && (
                <button
                  type="button"
                  onClick={() => {
                    void unlockGgAudio();
                    playGgMessageTapSound();
                    setInboxSubView('new-chat');
                  }}
                  aria-label="New chat"
                  title="New chat"
                  className="absolute bottom-20 right-4 z-20 w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FCD6E3] to-[#F4AFC7] text-[#1F2937] shadow-[0_8px_20px_rgba(225,77,124,0.22)] border border-white/80 hover:brightness-95 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                >
                  <Plus className="w-6 h-6" />
                </button>
              )}

              {/* Screen 1 Bottom Navigation Bar: Chat, Feed, Calls, Profile */}
              <nav
                aria-label="GG MESSAGE sections"
                className="shrink-0 grid grid-cols-4 h-16 border-t border-[#F4DCE6] bg-gradient-to-r from-[#FFF8FA] via-[#FFF0F5] to-[#FFF6F9]"
              >
                {(
                  [
                    {
                      id: 'chats',
                      label: 'Chat',
                      icon: MessageCircle,
                      badge: totalUnreadCount,
                    },
                    {
                      id: 'feed',
                      label: 'Feed',
                      icon: Newspaper,
                      badge: feedUnreadBadge,
                    },
                    { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
                    { id: 'tools', label: 'Profile', icon: User, badge: 0 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = bottomTab === tab.id;
                  const activePillClass =
                    tab.id === 'feed'
                      ? 'bg-[#EC5A87] text-white shadow-xs'
                      : tab.id === 'chats'
                        ? 'bg-[#FAD2E0] text-[#1877F2]'
                        : 'bg-[#FAD2E0] text-[#E14D7C]';
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        void unlockGgAudio();
                        playGgMessageTapSound();
                        setBottomTab(tab.id);
                      }}
                      className="flex flex-col items-center justify-center gap-1 cursor-pointer relative"
                    >
                      <span
                        className={`relative px-4 py-1 rounded-full transition-colors ${
                          active ? activePillClass : 'text-[#64748B]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        {tab.badge > 0 && (
                          <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E14D7C] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                            {tab.badge > 99 ? '99+' : tab.badge}
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-[11px] leading-none ${
                          active
                            ? 'font-bold text-[#111827]'
                            : 'font-medium text-[#64748B]'
                        }`}
                      >
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </section>

            {/* Desktop Empty-State Right Pane */}
            {bottomTab !== 'tools' && (
              <section
                className={`hidden md:flex flex-col h-full min-h-0 overflow-hidden ${chatWallpaperClass}`}
              >
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <img
                    src="/gg-message-logo.png"
                    alt="GG MESSAGE"
                    className="w-16 h-16 rounded-full object-cover border border-[#0F4C5C]/20 bg-white shadow-xs"
                  />
                  <div className="space-y-1.5 max-w-sm rounded-2xl bg-white/95 px-6 py-5 border border-black/5 shadow-xs">
                    <h2 className="text-base font-bold text-[#111b21]">
                      Select a conversation
                    </h2>
                    <p className="text-xs text-[#54656f]">
                      Choose a chat on the left, tap New Chat to connect with customers, or open Settings to manage your customer profile.
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInboxSubView('new-chat')}
                        className="rounded-xl bg-[#0F4C5C] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        New Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => setInboxSubView('settings')}
                        className="rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-bold text-[#111b21] cursor-pointer"
                      >
                        Settings
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Camera Quick-Send Recipient Picker Modal */}
      {canPortal &&
        loggedInCustomer &&
        cameraDraftMedia &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Send captured media"
            onClick={() => setCameraDraftMedia(null)}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#111b21] truncate">
                    Send {cameraDraftMedia.type} to...
                  </h3>
                  <p className="text-[11px] text-[#667781] truncate">
                    {cameraDraftMedia.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraDraftMedia(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5F9]">
                {friendAndSyncedPeers.length === 0 ? (
                  <div className="p-6 text-center space-y-3">
                    <p className="text-xs text-[#667781]">
                      Sync phone contacts or search a customer first to send captured photos or videos.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraDraftMedia(null);
                        setInboxSubView('new-chat');
                      }}
                      className="rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Find Customers
                    </button>
                  </div>
                ) : (
                  friendAndSyncedPeers.map((peer) => (
                    <button
                      key={`cam-send-${peer.id}`}
                      type="button"
                      disabled={cameraSendingPeerId !== null}
                      onClick={() => void handleSendCameraDraftToPeer(peer)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] text-left cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CustomerAvatar
                          photoDataUrl={peer.profilePhotoDataUrl}
                          name={peer.savedContactName || peer.name}
                          size={40}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111b21] truncate">
                            {peer.savedContactName || peer.name}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#667781] truncate">
                            ID: {peer.id}
                          </div>
                        </div>
                      </div>
                      {cameraSendingPeerId === peer.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0F4C5C] shrink-0" />
                      ) : (
                        <Send className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* QR Card & Feature Detail Modals */}
      {canPortal &&
        loggedInCustomer &&
        createPortal(
          <>
            <GgQrCardModal
              open={qrModalOpen}
              initialTab={qrModalTab}
              customer={loggedInCustomer}
              messengerUrl="https://message.glamourgalleria.top"
              onClose={() => setQrModalOpen(false)}
              onOpenPeer={(peer) => void handleOpenDirectChat(peer)}
              onShareFeedback={(msg) => setChatToast(msg)}
            />
            <GgFeaturePanelModal
              panelKey={featurePanelKey}
              customer={loggedInCustomer}
              storefrontUrl={storefrontUrl}
              messengerUrl="https://message.glamourgalleria.top"
              prefs={userPrefs}
              soundsMuted={soundsMuted}
              notifPermission={notifPermission}
              starredMessages={starredMessages}
              callHistory={callHistory}
              connectedPeers={friendAndSyncedPeers}
              threads={allThreads}
              onClose={() => setFeaturePanelKey(null)}
              onUpdatePrefs={handleUpdateUserPrefs}
              onToggleSoundsMuted={handleToggleSoundsMuted}
              onUpdateNotifPermission={setNotifPermission}
              onOpenProfile={() => setInboxSubView('profile')}
              onOpenDirectory={() => setInboxSubView('new-chat')}
              onOpenPeerChat={(peer) => {
                void handleOpenDirectChat(peer);
              }}
              onUnstarMessage={handleUnstarMessage}
              onOpenStoreOrders={onOpenProfile}
              onClientUpdated={onClientUpdated}
              onSignOut={handleGgSignOut}
              blockedPeers={blockedPeersForModal}
              blockedIds={twoWayBlockedIdsList}
              onUnblockPeer={handleUnblockPeerById}
              busyBlockPeerId={blockingBusyPeerId}
              batteryOptIgnored={batteryOptIgnored}
              onRequestBatteryOptimization={
                isAndroidNativeBridgeAvailable()
                  ? () => {
                      requestIgnoreBatteryOptimization();
                      window.setTimeout(() => {
                        setBatteryOptIgnored(isBatteryOptimizationIgnored());
                      }, 800);
                    }
                  : undefined
              }
            />
          </>,
          document.body
        )}

      {/* Portal-Mounted WhatsApp-Style Full-Viewport 100dvh Locked Active Chat Shell */}
      {canPortal &&
        loggedInCustomer &&
        activePeer &&
        createPortal(
          <div
            role="region"
            aria-label={`Chat with ${activePeer.name}`}
            className={`fixed inset-0 z-[60] flex h-[100dvh] w-full overflow-hidden ${effectiveChatBgClass}`}
          >
            {/* Desktop Left Inbox Sidebar (WhatsApp Web Split View) */}
            <aside className="hidden md:flex md:w-[340px] lg:w-[370px] h-full min-h-0 flex-col border-r border-[#d1d7db] bg-white shrink-0 overflow-hidden">
              <div className="shrink-0 px-4 py-3 bg-[#0F4C5C] text-white flex items-center justify-between gap-2 border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/gg-message-logo.png"
                    alt="GG MESSAGE"
                    className="w-8 h-8 rounded-full object-cover bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">GG MESSAGE</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveThreadId(null);
                      setActivePeerOverride(null);
                      setInboxSubView('new-chat');
                    }}
                    title="New chat"
                    aria-label="New chat"
                    className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveThreadId(null);
                      setActivePeerOverride(null);
                      setInboxSubView('settings');
                    }}
                    title="Settings"
                    aria-label="Settings"
                    className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5F9]">
                {allThreads.map((thread) => {
                  const peer = getPeerFromThread(thread, myId, directoryById);
                  const peerOnline = isPeerCurrentlyOnline(peer, presenceNowMs);
                  const peerTyping = isPeerTypingInThread(
                    thread,
                    peer.id,
                    typingNowMs
                  );
                  const isSelected = activeThreadId === thread.id;
                  const unread = Number(thread.unreadCountByUser?.[myId]) || 0;
                  return (
                    <button
                      key={`split-${thread.id}`}
                      type="button"
                      onClick={() => {
                        void unlockGgAudio();
                        playGgMessageTapSound();
                        setChatMenuOpen(false);
                        setChatMenuMoreOpen(false);
                        setContactProfileOpen(false);
                        setChatSearchOpen(false);
                        setChatSearchQuery('');
                        setActiveThreadId(thread.id);
                        setActivePeerOverride(peer);
                      }}
                      className={`w-full px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer ${
                        isSelected ? 'bg-[#F0FDFA]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <CustomerAvatar
                        photoDataUrl={peer.profilePhotoDataUrl}
                        name={peer.savedContactName || peer.name}
                        size={40}
                        showOnlineDot={peerOnline}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold text-[#111b21] truncate">
                              {peer.savedContactName || peer.name}
                            </span>
                            {peer.kycVerified && (
                              <GgVerifiedBlueTick size={12} />
                            )}
                            {peerOnline && !peerTyping && (
                              <span className="text-[10px] font-semibold text-[#16A34A] shrink-0">
                                Online
                              </span>
                            )}
                          </div>
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#0F4C5C] text-white text-[10px] font-mono-num font-bold flex items-center justify-center shrink-0">
                              {unread}
                            </span>
                          )}
                        </div>
                        {peerTyping ? (
                          <div className="text-[11px] font-semibold text-[#16A34A] truncate mt-0.5">
                            Typing...
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#667781] truncate mt-0.5">
                            {thread.lastMessageText || 'Say hello...'}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right / Mobile Full-Screen WhatsApp Locked Chat Column */}
            <div
              className={`relative flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden ${effectiveChatBgClass}`}
            >
              {activeThreadTheme?.imageUrl && (
                <>
                  <img
                    src={activeThreadTheme.imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-black/15 pointer-events-none"
                  />
                </>
              )}

              {/* Top Bar: Fixed Sticky WhatsApp Header */}
              <header className="relative shrink-0 z-20 bg-[#0F4C5C] text-white px-2 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-1.5 shadow-sm border-b border-white/10">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() =>
                      stepBackInsideGgMessage(() => {
                        setChatMenuOpen(false);
                        setChatMenuMoreOpen(false);
                        setContactProfileOpen(false);
                        setChatSearchOpen(false);
                        setChatSearchQuery('');
                        setActiveThreadId(null);
                        setActivePeerOverride(null);
                      })
                    }
                    aria-label="Back to customer list"
                    title="Back"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full text-white hover:bg-white/15 active:bg-white/25 cursor-pointer shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>

                  {/* Clickable Peer Profile Trigger -> Opens Contact Profile View */}
                  {(() => {
                    const activePeerPresence = formatPeerLastSeen(
                      activePeer,
                      presenceNowMs
                    );
                    const activePeerTyping = isPeerTypingInThread(
                      activeThread,
                      activePeer.id,
                      typingNowMs
                    );
                    return (
                      <button
                        type="button"
                        onClick={() => setInspectedPeer(sanitizePeerForInspect(activePeer))}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left rounded-xl py-0.5 px-1 hover:bg-white/10 transition-colors cursor-pointer"
                        title={`View ${activePeer.name} profile`}
                      >
                        <CustomerAvatar
                          photoDataUrl={activePeer.profilePhotoDataUrl}
                          name={activePeer.savedContactName || activePeer.name}
                          size={40}
                          showOnlineDot={activePeerPresence.online}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm sm:text-[15px] font-bold text-white truncate leading-tight">
                              {activePeer.savedContactName || activePeer.name}
                            </span>
                            {activePeer.kycVerified && (
                              <GgVerifiedBlueTick size={14} />
                            )}
                            {isPeerMuted && (
                              <BellOff className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                            )}
                            {isPeerBlocked && (
                              <Ban className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-teal-100/95 truncate mt-0.5">
                            {activePeerTyping ? (
                              <>
                                <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse shrink-0" />
                                <span className="font-semibold text-[#86EFAC]">
                                  Typing...
                                </span>
                              </>
                            ) : activePeerPresence.online ? (
                              <>
                                <span className="w-2 h-2 rounded-full bg-[#4ADE80] shrink-0" />
                                <span className="font-semibold text-[#BBF7D0]">
                                  Active now
                                </span>
                              </>
                            ) : activePeerPresence.label ? (
                              <span className="truncate">
                                {activePeerPresence.label}
                              </span>
                            ) : (
                              <span className="font-mono-num truncate">
                                {formatGgHandle(
                                  activePeer.ggHandle,
                                  activePeer.name,
                                  activePeer.id
                                )}
                                {canViewPeerProfileInfo(activePeer) && activePeer.city
                                  ? ` · ${activePeer.city}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })()}
                </div>

                {/* Audio Call + Video Call + Three-Dot Chat Menu */}
                <div className="relative flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startOutgoingCall('audio')}
                    disabled={callPhase !== 'idle' || isPeerBlocked}
                    title={isPeerBlocked ? 'Blocked' : 'Audio Call'}
                    aria-label="Audio Call"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full text-white hover:bg-white/15 active:bg-white/25 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <Phone className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void startOutgoingCall('video')}
                    disabled={callPhase !== 'idle' || isPeerBlocked}
                    title={isPeerBlocked ? 'Blocked' : 'Video Call'}
                    aria-label="Video Call"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full text-white hover:bg-white/15 active:bg-white/25 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <Video className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatMenuMoreOpen(false);
                      setChatMenuOpen((prev) => !prev);
                    }}
                    aria-label="Chat options"
                    aria-expanded={chatMenuOpen}
                    aria-haspopup="menu"
                    title="More chat options"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full text-white hover:bg-white/15 active:bg-white/25 cursor-pointer transition-colors"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>

                  {chatMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        aria-hidden="true"
                        onClick={() => {
                          setChatMenuOpen(false);
                          setChatMenuMoreOpen(false);
                        }}
                      />
                      <div
                        role="menu"
                        aria-label="Conversation options"
                        className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-[#E5E7EB] bg-white py-1.5 text-[#111b21] shadow-2xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setChatMenuOpen(false);
                            setContactProfileOpen(true);
                          }}
                          className="w-full min-h-[42px] px-4 py-2 flex items-center gap-3 text-left text-xs font-semibold hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          <span>View contact</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setChatMenuOpen(false);
                            setChatSearchOpen((prev) => !prev);
                          }}
                          className="w-full min-h-[42px] px-4 py-2 flex items-center gap-3 text-left text-xs font-semibold hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <Search className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          <span>Search</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setChatMenuOpen(false);
                            setChatMediaDrawerOpen(true);
                          }}
                          className="w-full min-h-[42px] px-4 py-2 flex items-center gap-3 text-left text-xs font-semibold hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          <span>Media, links and docs</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setChatMenuOpen(false);
                            handleToggleMutePeer();
                          }}
                          className="w-full min-h-[42px] px-4 py-2 flex items-center gap-3 text-left text-xs font-semibold hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          {isPeerMuted ? (
                            <Bell className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          ) : (
                            <BellOff className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          )}
                          <span>
                            {isPeerMuted
                              ? 'Unmute notifications'
                              : 'Mute notifications'}
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setChatMenuOpen(false);
                            setFeaturePanelKey('new-group');
                          }}
                          className="w-full min-h-[42px] px-4 py-2 flex items-center gap-3 text-left text-xs font-semibold hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          <span>New group</span>
                        </button>

                        <div className="border-t border-[#F1F5F9] mt-1 pt-1">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setChatMenuMoreOpen((prev) => !prev)}
                            className="w-full min-h-[42px] px-4 py-2 flex items-center justify-between gap-2 text-left text-xs font-bold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer"
                          >
                            <span>More</span>
                            <ChevronRight
                              className={`w-4 h-4 transition-transform ${
                                chatMenuMoreOpen ? 'rotate-90' : ''
                              }`}
                            />
                          </button>

                          {chatMenuMoreOpen && (
                            <div className="bg-[#F8FAFC] border-t border-[#F1F5F9] py-1">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  setChatThemeModalOpen(true);
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Palette className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                <span>Chat theme</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  setReportModalOpen(true);
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Flag className="w-3.5 h-3.5 text-[#BE123C]" />
                                <span>Report</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  handleToggleBlockPeer();
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5 text-[#BE123C]" />
                                <span>{isPeerBlockedByMe ? 'Unblock' : 'Block'}</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  handleClearActiveChat();
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-[#54656f]" />
                                <span>Clear chat</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  handleExportActiveChat();
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                <span>Export chat</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChatMenuMoreOpen(false);
                                  void handleAddChatShortcut();
                                }}
                                className="w-full min-h-[38px] px-5 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Link2 className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                <span>Add shortcut</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </header>

              {/* In-Thread Search Bar */}
              {chatSearchOpen && (
                <div className="relative shrink-0 z-10 px-3 sm:px-4 py-2 bg-white border-b border-[#E5E7EB] flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#667781] shrink-0" />
                  <input
                    type="search"
                    autoFocus
                    value={chatSearchQuery}
                    onChange={(e) => setChatSearchQuery(e.target.value)}
                    placeholder="Search messages in this chat..."
                    className="flex-1 min-w-0 text-xs text-[#111b21] placeholder:text-[#667781] focus:outline-none"
                  />
                  {chatSearchQuery && (
                    <span className="text-[11px] font-mono-num text-[#0F4C5C] shrink-0">
                      {visibleChatMessages.length} found
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setChatSearchOpen(false);
                      setChatSearchQuery('');
                    }}
                    aria-label="Close message search"
                    className="p-1 text-[#54656f] hover:text-[#111b21] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Toast Feedback */}
              {chatToast && (
                <div className="relative shrink-0 z-10 px-3 sm:px-4 py-2 bg-[#ECFDF5] border-b border-[#A7F3D0] flex items-center justify-between gap-2 text-xs font-semibold text-[#047857]">
                  <span className="truncate">{chatToast}</span>
                  <button
                    type="button"
                    onClick={() => setChatToast('')}
                    aria-label="Dismiss notice"
                    className="p-0.5 text-[#047857] hover:opacity-75 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Inline Error Alert Banner */}
              {(chatError || callError) && (
                <div className="relative shrink-0 z-10 px-3 sm:px-4 py-2 bg-[#FFF1F2] border-b border-[#FECDD3] flex items-center justify-between gap-2 text-xs font-medium text-[#BE123C]">
                  <span className="flex-1 min-w-0">{callError || chatError}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {callError && lastCallAttemptRef.current && (
                      <>
                        {lastCallAttemptRef.current.mode === 'video' && (
                          <button
                            type="button"
                            onClick={() => {
                              const attempt = lastCallAttemptRef.current;
                              if (!attempt) return;
                              setCallError('');
                              void startOutgoingCall('audio', attempt.peer);
                            }}
                            className="rounded-lg border border-[#BE123C]/40 bg-white px-2.5 py-1 text-[11px] font-bold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
                          >
                            Audio Call
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const attempt = lastCallAttemptRef.current;
                            if (!attempt) return;
                            setCallError('');
                            void startOutgoingCall(attempt.mode, attempt.peer);
                          }}
                          className="rounded-lg bg-[#BE123C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#9F1239] cursor-pointer"
                        >
                          Retry
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setChatError('');
                        setCallError('');
                      }}
                      aria-label="Dismiss alert"
                      className="p-0.5 text-[#BE123C] hover:opacity-75 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Middle Scrollable Message Feed (ONLY scrollable container) */}
              <div
                ref={messagesScrollContainerRef}
                className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-3 space-y-2"
              >
                {messagesLoading && visibleChatMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center">
                    <span className="rounded-xl bg-white/90 px-4 py-2 text-xs font-semibold text-[#0F4C5C] shadow-2xs">
                      Loading messages...
                    </span>
                  </div>
                ) : visibleChatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6">
                    <div className="rounded-2xl bg-white/95 border border-black/5 px-5 py-4 max-w-xs space-y-2 shadow-xs">
                      <MessageSquare className="w-8 h-8 text-[#0F4C5C] mx-auto" />
                      <div className="text-sm font-bold text-[#111b21]">
                        {chatSearchOpen && chatSearchQuery.trim()
                          ? 'No matching messages'
                          : `Chat with ${activePeer.name}`}
                      </div>
                      <p className="text-xs text-[#54656f]">
                        {chatSearchOpen && chatSearchQuery.trim()
                          ? `Nothing matched "${chatSearchQuery.trim()}".`
                          : 'Send a text message, record a voice note, share compressed photos or videos, or start an audio/video call.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  visibleChatMessages.map((msg) => {
                    const isMine = msg.senderId === myId;

                    if (msg.type === 'call') {
                      const confirmDelete = confirmDeleteMsgId === msg.id;
                      const isDeleting = deletingMsgId === msg.id;
                      return (
                        <div
                          key={msg.id}
                          className="flex flex-col items-center py-1 gap-1"
                        >
                          <div className="inline-flex items-center gap-2 rounded-xl border border-black/5 bg-white/95 px-3.5 py-1.5 text-[11px] text-[#54656f] shadow-2xs">
                            {msg.callStatus === 'missed' ||
                            msg.callStatus === 'declined' ? (
                              <PhoneMissed className="w-3.5 h-3.5 text-[#BE123C]" />
                            ) : msg.callMode === 'video' ? (
                              <Video className="w-3.5 h-3.5 text-[#0F4C5C]" />
                            ) : (
                              <PhoneCall className="w-3.5 h-3.5 text-[#0F4C5C]" />
                            )}
                            <span className="font-semibold text-[#111b21]">
                              {msg.text}
                            </span>
                            <span className="text-[10px] text-[#667781] font-mono-num">
                              · {formatChatTimestamp(msg.createdAt)}
                            </span>
                            {isMine && (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteMsgId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  );
                                }}
                                aria-label="Delete sent call log"
                                title="Delete message"
                                className="p-0.5 text-[#94A3B8] hover:text-[#BE123C] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          {isMine && confirmDelete && (
                            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#FECDD3] px-2.5 py-1 text-[10px] shadow-xs">
                              <span className="font-semibold text-[#BE123C]">
                                Delete?
                              </span>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteSentMessage(msg);
                                }}
                                className="rounded bg-[#BE123C] px-2 py-0.5 font-bold text-white cursor-pointer disabled:opacity-60"
                              >
                                {isDeleting ? 'Deleting...' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteMsgId(null);
                                }}
                                className="rounded bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#475569] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    const isVoiceMessage =
                      msg.type === 'audio' ||
                      (msg.type === 'video' && msg.callMode === 'audio');
                    const mediaIsVideo =
                      !isVoiceMessage &&
                      (msg.type === 'video' ||
                        isVideoUrl(msg.mediaUrl, msg.mediaType));

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          onClick={() => {
                            void unlockGgAudio();
                            playGgMessageTapSound();
                          }}
                          className={`max-w-[84%] sm:max-w-[70%] rounded-2xl overflow-hidden shadow-2xs cursor-pointer ${
                            isMine
                              ? 'bg-[#d9fdd3] text-[#111b21] border border-[#bfe6b8]/80 rounded-tr-xs'
                              : 'bg-white text-[#111b21] border border-black/5 rounded-tl-xs'
                          }`}
                        >
                          {msg.mediaUrl && isVoiceMessage ? (
                            <GgVoiceMessageBubble
                              messageId={msg.id}
                              url={msg.mediaUrl}
                              durationSec={msg.callDurationSec}
                              isMine={isMine}
                            />
                          ) : msg.mediaUrl ? (
                            <div className="bg-black/5">
                              {mediaIsVideo ? (
                                <video
                                  src={msg.mediaUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full max-w-[320px] max-h-[260px] object-contain bg-black"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void unlockGgAudio();
                                    playGgMessageTapSound();
                                    setLightboxMedia({
                                      url: msg.mediaUrl || '',
                                      type: 'image',
                                    });
                                  }}
                                  className="block w-full cursor-pointer"
                                >
                                  <img
                                    src={getOptimizedMediaUrl(
                                      msg.mediaUrl,
                                      'image'
                                    )}
                                    alt={msg.text || 'Shared photo'}
                                    referrerPolicy="no-referrer"
                                    className="w-full max-w-[300px] max-h-[260px] object-cover block"
                                  />
                                </button>
                              )}
                            </div>
                          ) : null}
                          <div className="px-3 py-2 space-y-0.5">
                            {msg.text && !isVoiceMessage && (
                              <div
                                className={`${chatTextSizeClass} leading-relaxed whitespace-pre-wrap break-words`}
                              >
                                {msg.text}
                              </div>
                            )}
                            <div className="flex items-center justify-end gap-1.5 text-[10px] text-[#667781] font-mono-num">
                              {isMine && (
                                confirmDeleteMsgId === msg.id ? (
                                  <span
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 rounded-md bg-white/95 border border-[#FECDD3] px-1.5 py-0.5 mr-1"
                                  >
                                    <button
                                      type="button"
                                      disabled={deletingMsgId === msg.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleDeleteSentMessage(msg);
                                      }}
                                      className="font-bold text-[#BE123C] hover:underline cursor-pointer disabled:opacity-60"
                                    >
                                      {deletingMsgId === msg.id
                                        ? 'Deleting...'
                                        : 'Delete'}
                                    </button>
                                    <span className="text-[#CBD5E1]">·</span>
                                    <button
                                      type="button"
                                      disabled={deletingMsgId === msg.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmDeleteMsgId(null);
                                      }}
                                      className="font-semibold text-[#475569] hover:underline cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={deletingMsgId === msg.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteMsgId(msg.id);
                                    }}
                                    aria-label="Delete message"
                                    title="Delete message"
                                    className="p-0.5 text-[#667781] hover:text-[#BE123C] cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleStarMessage(msg, activePeer);
                                }}
                                aria-label={
                                  starredMessages.some((s) => s.id === msg.id)
                                    ? 'Unstar message'
                                    : 'Star message'
                                }
                                title="Star message"
                                className="p-0.5 hover:text-[#0F4C5C] cursor-pointer"
                              >
                                <Star
                                  className={`w-3 h-3 ${
                                    starredMessages.some((s) => s.id === msg.id)
                                      ? 'fill-[#F59E0B] text-[#F59E0B]'
                                      : 'text-[#94A3B8]'
                                  }`}
                                />
                              </button>
                              <span>{formatChatTimestamp(msg.createdAt)}</span>
                              {isMine && (
                                <Check className="w-3 h-3 text-[#0F4C5C] shrink-0" />
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {isPeerBlocked && (
                <div className="relative shrink-0 z-10 px-4 py-2 bg-[#FFF1F2] border-t border-[#FECDD3] flex items-center justify-between gap-2 text-xs text-[#BE123C]">
                  <span className="truncate font-semibold">
                    {isPeerBlockedByMe
                      ? `You blocked ${activePeer.savedContactName || activePeer.name}.`
                      : 'Messaging and calling are unavailable for this account.'}
                  </span>
                  {isPeerBlockedByMe && (
                    <button
                      type="button"
                      disabled={blockingBusyPeerId === activePeer.id}
                      onClick={handleToggleBlockPeer}
                      className="rounded-lg border border-[#BE123C] bg-white px-2.5 py-1 text-[11px] font-bold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {blockingBusyPeerId === activePeer.id ? 'Updating...' : 'Unblock'}
                    </button>
                  )}
                </div>
              )}

              {/* Upload Progress Indicator */}
              {uploadingMediaType && (
                <div className="relative shrink-0 z-10 px-4 py-2 border-t border-[#bfe6b8] bg-[#e7fce3] flex items-center justify-between gap-3 text-xs font-semibold text-[#0F4C5C]">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {sendingVoiceNote
                        ? 'Sending voice note...'
                        : `Uploading ${
                            uploadingMediaType === 'video' ? 'video' : 'photo'
                          }...`}
                    </span>
                  </div>
                  <span className="font-mono-num">{uploadProgress}%</span>
                </div>
              )}

              {/* Bottom Composer Bar (Always Unlocked Direct Messaging + Voice Note Recorder) */}
              {isRecordingVoice || sendingVoiceNote ? (
                <div className="relative shrink-0 z-20 px-2.5 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-[#d1d7db] bg-[#f0f2f5] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={sendingVoiceNote}
                    onClick={cancelVoiceRecording}
                    aria-label="Cancel voice recording"
                    title="Cancel"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white border border-[#FECDD3] text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-45 shrink-0 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0 rounded-full border border-[#d1d7db] bg-white px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
                      <span className="text-xs font-semibold text-[#111b21] truncate">
                        {sendingVoiceNote
                          ? 'Uploading voice note...'
                          : 'Recording voice message...'}
                      </span>
                    </div>
                    <span className="text-xs font-mono-num font-bold text-[#0F4C5C] shrink-0">
                      {formatDurationClock(voiceRecordSec)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={sendingVoiceNote}
                    onClick={() => void sendVoiceRecording()}
                    aria-label="Send voice message"
                    title="Send voice message"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0F4C5C] hover:bg-[#0c3e4b] text-white shadow-xs disabled:opacity-45 shrink-0 cursor-pointer transition-colors"
                  >
                    {sendingVoiceNote ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSendTextMessage}
                  className="relative shrink-0 z-20 px-2.5 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-[#d1d7db] bg-[#f0f2f5] flex items-center gap-1.5 sm:gap-2"
                >
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleMediaFileSelected(e, 'image')}
                    className="sr-only"
                  />
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    onChange={(e) => void handleMediaFileSelected(e, 'video')}
                    className="sr-only"
                  />

                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={Boolean(uploadingMediaType) || isPeerBlocked}
                    title="Send Photo"
                    aria-label="Send Photo"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full text-[#54656f] hover:bg-black/5 active:bg-black/10 disabled:opacity-45 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ImageIcon className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={Boolean(uploadingMediaType) || isPeerBlocked}
                    title="Send Video"
                    aria-label="Send Video"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full text-[#54656f] hover:bg-black/5 active:bg-black/10 disabled:opacity-45 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <Camera className="w-5 h-5" />
                  </button>

                  <input
                    type="text"
                    disabled={isPeerBlocked}
                    value={messageInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMessageInput(val);
                      notifyComposerTypingChanged(val);
                    }}
                    onBlur={() => clearTypingIndicatorNow()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !userPrefs.enterToSend) {
                        e.preventDefault();
                      }
                    }}
                    placeholder={
                      isPeerBlocked
                        ? 'Messaging disabled for blocked chat'
                        : `Message ${activePeer.name}...`
                    }
                    className="flex-1 min-w-0 rounded-full border border-[#d1d7db] bg-white px-4 py-2.5 text-sm text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:outline-none disabled:bg-slate-100"
                  />

                  {messageInput.trim() ? (
                    <button
                      type="submit"
                      disabled={sendingMessage || isPeerBlocked}
                      aria-label="Send message"
                      title="Send"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0F4C5C] hover:bg-[#0c3e4b] text-white shadow-xs disabled:opacity-45 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      {sendingMessage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        Boolean(uploadingMediaType) || sendingMessage || isPeerBlocked
                      }
                      onClick={() => void startVoiceRecording()}
                      aria-label="Record voice message"
                      title="Record voice message"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0F4C5C] hover:bg-[#0c3e4b] text-white shadow-xs disabled:opacity-45 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}
                </form>
              )}

              {/* Contact Profile Overlay */}
              {contactProfileOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Contact profile"
                  onClick={() => setContactProfileOpen(false)}
                  className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full sm:max-w-md max-h-[88dvh] rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl flex flex-col overflow-hidden"
                  >
                    <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#111b21]">
                        Contact Profile
                      </h3>
                      <button
                        type="button"
                        onClick={() => setContactProfileOpen(false)}
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto pb-6 space-y-4">
                      {(() => {
                        const modalPresence = formatPeerLastSeen(
                          activePeer,
                          presenceNowMs
                        );
                        const peerDisplayName =
                          activePeer.savedContactName || activePeer.name;
                        const isSavedPhone = isMatchedSavedPhoneContact(activePeer);
                        const isLockedContact = Boolean(
                          activePeer.profileLocked &&
                            activePeer.id !== myId &&
                            !acceptedFriendIds.has(activePeer.id)
                        );
                        const canViewInfo =
                          !isLockedContact && canViewPeerProfileInfo(activePeer);
                        const peerFullPhone = isSavedPhone
                          ? activePeer.fullPhone || activePeer.normalizedPhone
                          : undefined;
                        const conn = getConnectionForPeer(activePeer.id);
                        const peerPosts = isPeerBlocked
                          ? []
                          : feedPosts.filter((p) => {
                              if (p.authorId !== activePeer.id) return false;
                              const priv = p.privacy || 'contacts';
                              if (isLockedContact) {
                                return !p.isDemo && priv === 'public';
                              }
                              if (priv === 'only_me') return false;
                              if (priv === 'public') return true;
                              if (priv === 'friends') {
                                return acceptedFriendIds.has(activePeer.id);
                              }
                              return (
                                Boolean(p.isDemo) ||
                                isSavedPhone ||
                                acceptedFriendIds.has(activePeer.id)
                              );
                            });
                        return (
                          <>
                            {activePeer.coverPhotoDataUrl && (
                              <div className="h-32 w-full bg-slate-900 overflow-hidden">
                                <img
                                  src={getOptimizedMediaUrl(
                                    activePeer.coverPhotoDataUrl,
                                    'image'
                                  )}
                                  alt={`${peerDisplayName} cover`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div className="px-5 pt-3 flex flex-col items-center text-center space-y-2">
                              <div
                                className={
                                  activePeer.coverPhotoDataUrl
                                    ? '-mt-12 rounded-full ring-4 ring-white bg-white'
                                    : ''
                                }
                              >
                                <CustomerAvatar
                                  photoDataUrl={activePeer.profilePhotoDataUrl}
                                  name={peerDisplayName}
                                  size={84}
                                  showOnlineDot={modalPresence.online}
                                  onClick={() =>
                                    setProfilePhotoLightbox({
                                      photoDataUrl: activePeer.profilePhotoDataUrl,
                                      name: peerDisplayName,
                                      subtitle:
                                        peerFullPhone ||
                                        formatGgHandle(
                                          activePeer.ggHandle,
                                          activePeer.name,
                                          activePeer.id
                                        ),
                                    })
                                  }
                                  ariaLabel={`View ${peerDisplayName} profile photo`}
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                  <span className="text-lg font-bold text-[#111b21]">
                                    {peerDisplayName}
                                  </span>
                                  {activePeer.kycVerified && (
                                    <GgVerifiedBlueTick size={16} />
                                  )}
                                </div>
                                {modalPresence.online ? (
                                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] mt-0.5">
                                    <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                                    <span>Active now</span>
                                  </div>
                                ) : modalPresence.label ? (
                                  <div className="text-xs text-[#667781] mt-0.5">
                                    {modalPresence.label}
                                  </div>
                                ) : null}
                                <div className="text-xs font-bold text-[#0F4C5C] mt-0.5">
                                  {formatGgHandle(
                                    activePeer.ggHandle,
                                    activePeer.name,
                                    activePeer.id
                                  )}
                                </div>
                                <div className="text-[11px] font-mono-num text-[#667781] mt-0.5">
                                  ID: {activePeer.id}
                                </div>
                              </div>

                              {activePeer.bio && (
                                <p className="text-xs text-[#334155] max-w-sm leading-relaxed">
                                  {activePeer.bio}
                                </p>
                              )}

                              <div className="text-xs text-[#54656f] space-y-1">
                                {peerFullPhone ? (
                                  <div className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1 font-mono-num font-bold text-[#111b21]">
                                    <Phone className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                    <span>{peerFullPhone}</span>
                                  </div>
                                ) : (
                                  isSavedPhone &&
                                  !userPrefs.hidePhoneTail &&
                                  activePeer.phoneTail && (
                                    <div className="font-mono-num">
                                      Mobile ending ••••{activePeer.phoneTail}
                                    </div>
                                  )
                                )}

                                {canViewInfo ? (
                                  <>
                                    {activePeer.birthday && (
                                      <div>
                                        {(() => {
                                          const ts = Date.parse(activePeer.birthday);
                                          const formatted = Number.isFinite(ts)
                                            ? new Date(ts).toLocaleDateString('en-US', {
                                                month: 'long',
                                                day: 'numeric',
                                                year: 'numeric',
                                              })
                                            : activePeer.birthday;
                                          return activePeer.age
                                            ? `${formatted} (Age: ${activePeer.age})`
                                            : formatted;
                                        })()}
                                      </div>
                                    )}
                                    {!activePeer.birthday && activePeer.age && (
                                      <div>Age: {activePeer.age}</div>
                                    )}
                                    {activePeer.roleType === 'student' &&
                                      (activePeer.schoolName || activePeer.education) && (
                                        <div>
                                          Student at{' '}
                                          {activePeer.schoolName || activePeer.education}
                                        </div>
                                      )}
                                    {activePeer.roleType === 'working' &&
                                      (activePeer.workTitle || activePeer.workplace) && (
                                        <div>
                                          {activePeer.workTitle || activePeer.workplace}
                                        </div>
                                      )}
                                    {!activePeer.roleType && activePeer.workplace && (
                                      <div>Works at {activePeer.workplace}</div>
                                    )}
                                    {!activePeer.roleType && activePeer.education && (
                                      <div>Studied at {activePeer.education}</div>
                                    )}
                                    {(activePeer.district ||
                                      activePeer.country ||
                                      activePeer.city ||
                                      activePeer.state) && (
                                      <div>
                                        {[
                                          activePeer.district || activePeer.city,
                                          activePeer.state,
                                          activePeer.country,
                                        ]
                                          .filter(Boolean)
                                          .join(', ')}
                                      </div>
                                    )}
                                    {activePeer.hometown && (
                                      <div>From {activePeer.hometown}</div>
                                    )}
                                    {activePeer.email && <div>{activePeer.email}</div>}
                                  </>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] px-2.5 py-1 text-[11px] text-[#64748B]">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>
                                      Personal info hidden by user&apos;s privacy setting
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Friend Request Status Row inside Chat Contact Profile */}
                              {!isPeerBlocked && (
                                <div className="pt-1 flex items-center justify-center gap-2">
                                  {!conn ? (
                                    <button
                                      type="button"
                                      disabled={connectionBusyPeerId === activePeer.id}
                                      onClick={() =>
                                        void handleSendFriendRequest(activePeer)
                                      }
                                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#0F4C5C]/30 bg-[#F0FDFA] px-3.5 text-xs font-bold text-[#0F4C5C] cursor-pointer"
                                    >
                                      <UserPlus className="w-3.5 h-3.5" />
                                      <span>Add Friend</span>
                                    </button>
                                  ) : conn.status === 'pending' &&
                                    conn.requesterId === myId ? (
                                    <button
                                      type="button"
                                      disabled={connectionBusyPeerId === activePeer.id}
                                      onClick={() =>
                                        void handleCancelOrRemoveConnection(
                                          conn,
                                          peerDisplayName
                                        )
                                      }
                                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#475569] cursor-pointer"
                                    >
                                      <Clock className="w-3.5 h-3.5" />
                                      <span>Cancel Friend Request</span>
                                    </button>
                                  ) : conn.status === 'pending' &&
                                    conn.receiverId === myId ? (
                                    <button
                                      type="button"
                                      disabled={connectionBusyPeerId === activePeer.id}
                                      onClick={() =>
                                        void handleRespondConnection(
                                          conn,
                                          'accepted',
                                          activePeer
                                        )
                                      }
                                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#047857] px-3.5 text-xs font-bold text-white cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Accept Friend Request</span>
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#047857]">
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>Friends</span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setContactProfileOpen(false);
                                      setInspectedPeer(
                                        sanitizePeerForInspect(activePeer)
                                      );
                                    }}
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#111b21] hover:bg-[#F8FAFC] cursor-pointer"
                                  >
                                    <User className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                    <span>View Profile</span>
                                  </button>
                                </div>
                              )}

                              {peerPosts.length > 0 && (
                                <div className="w-full pt-2 text-left">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#667781] mb-1.5">
                                    Recent Posts ({peerPosts.length})
                                  </div>
                                  <div className="space-y-2">
                                    {peerPosts.slice(0, 3).map((post) => (
                                      <div
                                        key={`cp-post-${post.id}`}
                                        className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-2.5 text-xs text-[#111b21]"
                                      >
                                        {post.text && (
                                          <p className="line-clamp-2">{post.text}</p>
                                        )}
                                        {post.mediaUrl && post.kind === 'photo' && (
                                          <img
                                            src={getOptimizedMediaUrl(
                                              post.mediaUrl,
                                              'image'
                                            )}
                                            alt={peerDisplayName}
                                            referrerPolicy="no-referrer"
                                            className="mt-1.5 w-full max-h-36 object-cover rounded-lg"
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="px-5 space-y-4">

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={isPeerBlocked}
                          onClick={() => {
                            setContactProfileOpen(false);
                            void startOutgoingCall('audio');
                          }}
                          className="min-h-[44px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Phone className="w-4 h-4" />
                          <span>Audio Call</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPeerBlocked}
                          onClick={() => {
                            setContactProfileOpen(false);
                            void startOutgoingCall('video');
                          }}
                          className="min-h-[44px] rounded-xl border border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#CCFBF1] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Video className="w-4 h-4" />
                          <span>Video Call</span>
                        </button>
                      </div>

                      <div className="rounded-2xl border border-[#E5E7EB] divide-y divide-[#F1F5F9]">
                        <button
                          type="button"
                          onClick={() => {
                            setContactProfileOpen(false);
                            setChatMediaDrawerOpen(true);
                          }}
                          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[#111b21] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <ImageIcon className="w-4 h-4 text-[#0F4C5C]" />
                            <span>Media, links and docs</span>
                          </span>
                          <span className="font-mono-num text-[#667781]">
                            {sharedChatMedia.length +
                              sharedChatLinks.length +
                              sharedChatAudio.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleMutePeer}
                          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[#111b21] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            {isPeerMuted ? (
                              <Bell className="w-4 h-4 text-[#0F4C5C]" />
                            ) : (
                              <BellOff className="w-4 h-4 text-[#0F4C5C]" />
                            )}
                            <span>
                              {isPeerMuted
                                ? 'Unmute notifications'
                                : 'Mute notifications'}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={blockingBusyPeerId === activePeer.id}
                          onClick={handleToggleBlockPeer}
                          className="w-full px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer disabled:opacity-50"
                        >
                          <Ban className="w-4 h-4" />
                          <span>
                            {blockingBusyPeerId === activePeer.id
                              ? 'Updating...'
                              : isPeerBlockedByMe
                                ? `Unblock ${activePeer.name}`
                                : `Block ${activePeer.name}`}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setContactProfileOpen(false);
                            setReportModalOpen(true);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer"
                        >
                          <Flag className="w-4 h-4" />
                          <span>Report {activePeer.name}</span>
                        </button>
                      </div>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* Shared Media, Links & Audio Drawer */}
              {chatMediaDrawerOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Media, links and docs"
                  onClick={() => setChatMediaDrawerOpen(false)}
                  className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full sm:max-w-lg max-h-[85dvh] rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl flex flex-col overflow-hidden"
                  >
                    <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#111b21]">
                        Media, links and docs
                      </h3>
                      <button
                        type="button"
                        onClick={() => setChatMediaDrawerOpen(false)}
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-5">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider">
                          Photos &amp; Videos ({sharedChatMedia.length})
                        </div>
                        {sharedChatMedia.length === 0 ? (
                          <div className="text-xs text-[#667781]">
                            No photos or videos shared in this conversation yet.
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            {sharedChatMedia.map((m) => {
                              const vid =
                                m.type === 'video' ||
                                isVideoUrl(m.mediaUrl, m.mediaType);
                              return vid ? (
                                <video
                                  key={`arch-${m.id}`}
                                  src={m.mediaUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-24 rounded-xl object-cover bg-black"
                                />
                              ) : (
                                <button
                                  key={`arch-${m.id}`}
                                  type="button"
                                  onClick={() =>
                                    setLightboxMedia({
                                      url: m.mediaUrl || '',
                                      type: 'image',
                                    })
                                  }
                                  className="h-24 rounded-xl overflow-hidden border border-[#E5E7EB] cursor-pointer"
                                >
                                  <img
                                    src={getOptimizedMediaUrl(m.mediaUrl, 'image')}
                                    alt="Shared chat media"
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider">
                          Voice Messages ({sharedChatAudio.length})
                        </div>
                        {sharedChatAudio.length === 0 ? (
                          <div className="text-xs text-[#667781]">
                            No voice messages yet.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {sharedChatAudio.map((m) => (
                              <div
                                key={`aud-${m.id}`}
                                className="rounded-xl border border-[#E5E7EB] p-2.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="truncate font-semibold">
                                  {m.text || 'Voice note'}
                                </span>
                                <span className="font-mono-num text-[10px] text-[#667781] shrink-0">
                                  {formatChatTimestamp(m.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-[#0F4C5C] uppercase tracking-wider">
                          Links ({sharedChatLinks.length})
                        </div>
                        {sharedChatLinks.length === 0 ? (
                          <div className="text-xs text-[#667781]">
                            No links shared in this conversation yet.
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {sharedChatLinks.map((lnk) => (
                              <a
                                key={lnk.id}
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block rounded-xl border border-[#E5E7EB] p-2.5 text-xs text-[#0F4C5C] font-semibold hover:bg-[#F0FDFA] break-all"
                              >
                                {lnk.url}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Per-Thread Chat Theme Modal */}
              {chatThemeModalOpen && activeThreadId && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Chat theme"
                  onClick={() => setChatThemeModalOpen(false)}
                  className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#111b21]">
                          Chat Theme
                        </h3>
                        <p className="text-[11px] text-[#667781]">
                          Personal wallpaper for this conversation only
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setChatThemeModalOpen(false)}
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'classic', label: 'Classic', swatch: 'bg-[#efeae2]' },
                          { id: 'pearl', label: 'Pearl', swatch: 'bg-[#FDF9FC]' },
                          { id: 'mint', label: 'Mint', swatch: 'bg-[#ecfdf5]' },
                          { id: 'slate', label: 'Slate', swatch: 'bg-[#e2e8f0]' },
                          { id: 'night', label: 'Night', swatch: 'bg-[#0f172a]' },
                        ] as Array<{ id: GgChatThemePreset; label: string; swatch: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            handleUpdateUserPrefs({
                              chatThemesByThread: {
                                ...userPrefs.chatThemesByThread,
                                [activeThreadId]: {
                                  ...(userPrefs.chatThemesByThread[activeThreadId] || {}),
                                  preset: opt.id,
                                },
                              },
                            });
                            setChatToast(`Applied ${opt.label} chat theme.`);
                          }}
                          className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer ${
                            (activeThreadTheme?.preset || 'classic') === opt.id
                              ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                              : 'border-[#E5E7EB] bg-white text-[#111b21]'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border border-black/10 ${opt.swatch}`} />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>

                    <input
                      ref={chatThemeInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadChatThemePhoto(e)}
                      className="sr-only"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={chatThemeUploading}
                        onClick={() => chatThemeInputRef.current?.click()}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
                      >
                        {chatThemeUploading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                        <span>
                          {chatThemeUploading
                            ? 'Uploading (~80KB)...'
                            : 'Upload Custom Wallpaper'}
                        </span>
                      </button>
                      {activeThreadTheme?.imageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdateUserPrefs({
                              chatThemesByThread: {
                                ...userPrefs.chatThemesByThread,
                                [activeThreadId]: {
                                  ...(userPrefs.chatThemesByThread[activeThreadId] || {}),
                                  imageUrl: '',
                                },
                              },
                            });
                            setChatToast('Removed custom wallpaper.');
                          }}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs font-bold text-[#BE123C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Report Peer Modal */}
              {reportModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Report ${activePeer.name}`}
                  onClick={() => setReportModalOpen(false)}
                  className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => void handleSubmitPeerReport(e)}
                    className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#111b21]">
                        Report {activePeer.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setReportModalOpen(false)}
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#54656f]">
                      Describe the issue so Glamour Galleria moderation can review this account.
                    </p>
                    <textarea
                      required
                      rows={3}
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Spam, unwanted calls, harassment, or suspicious link..."
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportModalOpen(false)}
                        className="rounded-xl border border-[#D1D5DB] px-4 py-2 text-xs font-bold text-[#54656f] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={reportBusy || !reportReason.trim()}
                        className="rounded-xl bg-[#BE123C] px-4 py-2 text-xs font-bold text-white hover:bg-[#9F1239] disabled:opacity-50 cursor-pointer"
                      >
                        {reportBusy ? 'Submitting...' : 'Submit Report'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Portal-Mounted Incoming Call Modal (Topmost Viewport Layer) */}
      {canPortal &&
        activeIncomingRing &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Incoming call"
            className="fixed inset-0 z-[10020] flex items-center justify-center bg-[#0F172A]/80 backdrop-blur-md p-4"
          >
            <div className="w-full max-w-sm rounded-3xl border border-[#EFE2F5] bg-white p-6 text-center shadow-2xl space-y-5">
              <div className="flex flex-col items-center space-y-3">
                <div className="relative">
                  <div className="absolute -inset-2 rounded-full bg-emerald-400/25 animate-ping pointer-events-none" />
                  <CustomerAvatar
                    photoDataUrl={activeIncomingRing.callerAvatar}
                    name={activeIncomingRing.callerName}
                    size={80}
                  />
                  <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0F4C5C] text-white flex items-center justify-center shadow-sm">
                    {activeIncomingRing.mode === 'video' ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <PhoneIncoming className="w-4 h-4" />
                    )}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#1F122B]">
                    {activeIncomingRing.callerName}
                  </h3>
                  <p className="text-xs font-semibold text-[#0F4C5C] mt-0.5">
                    Incoming GG MESSAGE{' '}
                    {activeIncomingRing.mode === 'video'
                      ? 'Video Call'
                      : 'Audio Call'}
                    ...
                  </p>
                  <p className="text-[10px] text-[#6B5B7B] mt-1">
                    In-app ringtone alert (active while browser tab is open)
                  </p>
                </div>

                {soundsMuted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGgSoundsMuted(false);
                      setSoundsMuted(false);
                      void unlockGgAudio().then((ok) => {
                        setAudioUnlocked(ok);
                        if (activeIncomingRing) {
                          startGgIncomingRingtone(activeIncomingRing.id);
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3 py-1.5 text-[11px] font-bold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Sounds Muted — Tap to Unmute</span>
                  </button>
                ) : (
                  !audioUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        void unlockGgAudio().then((ok) => {
                          setAudioUnlocked(ok);
                          if (ok && activeIncomingRing) {
                            startGgIncomingRingtone(activeIncomingRing.id);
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
                  onClick={() => void declineIncomingCall(activeIncomingRing)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-rose-700 shadow-md cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => void acceptIncomingCall(activeIncomingRing)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-md cursor-pointer"
                >
                  {activeIncomingRing.mode === 'video' ? (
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

      {/* Portal-Mounted Active Call UI (Full-Screen Overlay + Minimized Floating PiP) */}
      {canPortal &&
        callPhase !== 'idle' &&
        createPortal(
          <>
            {/* Persistent Dedicated Remote Audio Output (defaults to Earpiece on audio calls, Loudspeaker on video calls) */}
            <audio
              ref={remoteAudioRef}
              autoPlay
              playsInline
              muted={false}
              className="sr-only"
            />

            {isCallMinimized ? (
              /* Minimized Floating PiP Call Dock (above bottom nav) */
              <div
                role="dialog"
                aria-label="Minimized active call"
                className="no-print fixed bottom-20 right-3 sm:bottom-6 sm:right-6 z-[9999] w-[280px] sm:w-[310px] rounded-2xl border border-white/20 bg-slate-900/95 text-white p-3 shadow-2xl backdrop-blur-xl space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  {activeCall?.mode === 'video' && hasRemoteVideo ? (
                    <div className="w-12 h-16 rounded-xl overflow-hidden bg-black border border-white/15 shrink-0">
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <CustomerAvatar
                      photoDataUrl={peerDisplayAvatar}
                      name={peerDisplayName}
                      size={42}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold truncate">
                        {peerDisplayName}
                      </span>
                      {isCallReconnecting && (
                        <span className="inline-flex items-center rounded-full bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 animate-pulse shrink-0">
                          Reconnecting...
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] font-mono-num ${
                        isCallReconnecting
                          ? 'text-amber-300 font-semibold'
                          : 'text-emerald-300'
                      }`}
                    >
                      {isCallReconnecting
                        ? 'Reconnecting...'
                        : callPhase === 'connected'
                          ? `Connected · ${formatDurationClock(callElapsedSec)}`
                          : callPhase === 'ringing_outgoing'
                            ? 'Ringing...'
                            : 'Connecting...'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCallMinimized(false)}
                    aria-label="Expand call screen"
                    title="Expand call screen"
                    className="w-8 h-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={toggleMuteMic}
                    aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`flex-1 h-9 rounded-xl flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
                      micMuted
                        ? 'bg-white text-slate-900'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                    <span>{micMuted ? 'Unmute' : 'Mute'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleSpeakerRoute()}
                    aria-pressed={isLoudspeaker}
                    aria-label={
                      isLoudspeaker
                        ? 'Switch audio output to Earpiece'
                        : 'Switch audio output to Loudspeaker'
                    }
                    className={`flex-1 h-9 rounded-xl flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
                      isLoudspeaker
                        ? 'bg-teal-600 text-white'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {isLoudspeaker ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <Volume1 className="w-3.5 h-3.5" />
                    )}
                    <span>{isLoudspeaker ? 'Speaker' : 'Earpiece'}</span>
                  </button>
                  {(bluetoothAvailable || audioRouteMode === 'bluetooth') && (
                    <button
                      type="button"
                      onClick={() => void toggleBluetoothRoute()}
                      aria-pressed={audioRouteMode === 'bluetooth'}
                      aria-label="Route audio to Bluetooth headset"
                      className={`h-9 px-2.5 rounded-xl flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
                        audioRouteMode === 'bluetooth'
                          ? 'bg-sky-600 text-white'
                          : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      <Bluetooth className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void endActiveCall('ended')}
                    aria-label="End call"
                    className="flex-1 h-9 rounded-xl bg-rose-600 text-white hover:bg-rose-700 flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    <span>End</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Full-Screen Call Overlay with High-Z-Index Floating Control Bar */
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Active call"
                className="fixed inset-0 z-[9999] flex flex-col bg-[#0B1120] text-white"
              >
                {/* Top Status Bar */}
                <div className="relative z-[10008] px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 flex items-center justify-between bg-slate-950/70 backdrop-blur-md border-b border-white/10">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/gg-message-logo.png"
                      alt="GG MESSAGE"
                      className="w-9 h-9 rounded-full object-cover bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        {peerDisplayName}
                      </div>
                      <div
                        className={`text-xs font-mono-num ${
                          isCallReconnecting
                            ? 'text-amber-300 font-semibold animate-pulse'
                            : 'text-slate-300'
                        }`}
                      >
                        {isCallReconnecting
                          ? 'Reconnecting...'
                          : callPhase === 'starting'
                            ? 'Preparing microphone & camera...'
                            : callPhase === 'ringing_outgoing'
                              ? 'Ringing...'
                              : callPhase === 'connecting'
                                ? 'Connecting call...'
                                : `Connected · ${formatDurationClock(callElapsedSec)}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isCallReconnecting && (
                      <span className="inline-flex items-center rounded-full bg-amber-500/20 border border-amber-400/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 animate-pulse">
                        Reconnecting...
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-teal-300">
                      {activeCall?.mode === 'video' ? 'Video' : 'Audio'} ·{' '}
                      {audioRouteNote}
                      {callPhase === 'connected' && !isCallReconnecting
                        ? ` · ${callQualityLabel}`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCallMinimized(true)}
                      aria-label="Minimize call to floating PiP"
                      title="Minimize to PiP"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>PiP</span>
                    </button>
                  </div>
                </div>

                {/* Center Video / Audio Stage */}
                <div className="relative flex-1 flex items-center justify-center overflow-hidden pb-28 sm:pb-32">
                  {activeCall?.mode === 'video' ? (
                    <>
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          hasRemoteVideo && callPhase === 'connected'
                            ? 'opacity-100'
                            : 'opacity-0'
                        }`}
                      />
                      {isCallReconnecting && (
                        <div className="absolute top-4 left-4 z-[10006] inline-flex items-center gap-1.5 rounded-full bg-amber-500/90 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-lg animate-pulse">
                          <span>Reconnecting...</span>
                        </div>
                      )}
                      {(!hasRemoteVideo || callPhase !== 'connected') && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0B1120] px-6 text-center">
                          <CustomerAvatar
                            photoDataUrl={peerDisplayAvatar}
                            name={peerDisplayName}
                            size={104}
                          />
                          <div className="text-sm text-slate-300">
                            {isCallReconnecting
                              ? 'Reconnecting call...'
                              : callPhase === 'ringing_outgoing'
                                ? 'Waiting for answer...'
                                : 'Connecting video stream...'}
                          </div>
                        </div>
                      )}

                      {/* Top-Right PiP Local Self-View (clear of bottom control dock) */}
                      <div className="absolute top-4 right-4 z-[10005] w-24 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-white/30 bg-black shadow-2xl pointer-events-none">
                        <video
                          ref={localVideoRef}
                          autoPlay
                          muted
                          playsInline
                          className={`w-full h-full object-cover ${
                            facingMode === 'user' ? '-scale-x-100' : ''
                          } ${cameraOff ? 'opacity-0' : 'opacity-100'}`}
                        />
                        {cameraOff && (
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-[11px] font-semibold text-slate-300">
                            Camera Off
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-center px-6 space-y-4">
                      <CustomerAvatar
                        photoDataUrl={peerDisplayAvatar}
                        name={peerDisplayName}
                        size={118}
                      />
                      <div className="space-y-1">
                        <div className="text-xl sm:text-2xl font-bold">
                          {peerDisplayName}
                        </div>
                        <div
                          className={`text-sm font-mono-num ${
                            isCallReconnecting
                              ? 'text-amber-300 font-semibold animate-pulse'
                              : 'text-teal-300'
                          }`}
                        >
                          {isCallReconnecting
                            ? 'Reconnecting...'
                            : callPhase === 'connected'
                              ? formatDurationClock(callElapsedSec)
                              : callPhase === 'ringing_outgoing'
                                ? 'Ringing...'
                                : 'Connecting...'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* High-Z-Index Floating Call Control Bar (never clipped behind video/PiP/nav) */}
                <div className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[10010] w-[calc(100%-1.5rem)] max-w-lg pointer-events-auto">
                  <div className="rounded-3xl bg-slate-900/95 border border-white/25 px-3 sm:px-5 py-3 shadow-[0_16px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl flex items-center justify-around gap-1.5 sm:gap-3">
                    {/* 1. Mute / Unmute Mic */}
                    <button
                      type="button"
                      onClick={toggleMuteMic}
                      aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span
                        className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                          micMuted
                            ? 'bg-white text-slate-900'
                            : 'bg-white/20 text-white group-hover:bg-white/30'
                        }`}
                      >
                        {micMuted ? (
                          <MicOff className="w-5 h-5" />
                        ) : (
                          <Mic className="w-5 h-5" />
                        )}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-200">
                        {micMuted ? 'Unmute' : 'Mute'}
                      </span>
                    </button>

                    {/* 2 & 3. Video Camera Toggle & Flip Camera */}
                    {activeCall?.mode === 'video' && (
                      <>
                        <button
                          type="button"
                          onClick={toggleCamera}
                          aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
                          className="flex flex-col items-center gap-1 group cursor-pointer"
                        >
                          <span
                            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                              cameraOff
                                ? 'bg-white text-slate-900'
                                : 'bg-white/20 text-white group-hover:bg-white/30'
                            }`}
                          >
                            {cameraOff ? (
                              <VideoOff className="w-5 h-5" />
                            ) : (
                              <Video className="w-5 h-5" />
                            )}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-200">
                            {cameraOff ? 'Cam On' : 'Cam Off'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void switchCamera()}
                          aria-label="Flip camera"
                          className="flex flex-col items-center gap-1 group cursor-pointer"
                        >
                          <span className="w-12 h-12 rounded-full bg-white/20 text-white group-hover:bg-white/30 flex items-center justify-center transition-colors shadow-sm">
                            <SwitchCamera className="w-5 h-5" />
                          </span>
                          <span className="text-[10px] font-semibold text-slate-200">
                            Flip
                          </span>
                        </button>
                      </>
                    )}

                    {/* 4. Loudspeaker / Earpiece Audio Route Toggle */}
                    <button
                      type="button"
                      onClick={() => void toggleSpeakerRoute()}
                      aria-pressed={isLoudspeaker}
                      aria-label={
                        isLoudspeaker
                          ? 'Switch audio output to Earpiece'
                          : 'Switch audio output to Loudspeaker'
                      }
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span
                        className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                          isLoudspeaker
                            ? 'bg-teal-500 text-white'
                            : 'bg-white/20 text-white group-hover:bg-white/30'
                        }`}
                      >
                        {isLoudspeaker ? (
                          <Volume2 className="w-5 h-5" />
                        ) : (
                          <Volume1 className="w-5 h-5" />
                        )}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-200">
                        {isLoudspeaker ? 'Speaker' : 'Earpiece'}
                      </span>
                    </button>

                    {/* 4b. Bluetooth Audio Headset Route (works for both Audio & Video calls) */}
                    {(bluetoothAvailable || audioRouteMode === 'bluetooth') && (
                      <button
                        type="button"
                        onClick={() => void toggleBluetoothRoute()}
                        aria-pressed={audioRouteMode === 'bluetooth'}
                        aria-label="Toggle Bluetooth audio output"
                        className="flex flex-col items-center gap-1 group cursor-pointer"
                      >
                        <span
                          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                            audioRouteMode === 'bluetooth'
                              ? 'bg-sky-500 text-white'
                              : 'bg-white/20 text-white group-hover:bg-white/30'
                          }`}
                        >
                          <Bluetooth className="w-5 h-5" />
                        </span>
                        <span className="text-[10px] font-semibold text-slate-200">
                          Bluetooth
                        </span>
                      </button>
                    )}

                    {/* 5. Minimize / PiP */}
                    <button
                      type="button"
                      onClick={() => setIsCallMinimized(true)}
                      aria-label="Minimize call"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-white/20 text-white group-hover:bg-white/30 flex items-center justify-center transition-colors shadow-sm">
                        <Minimize2 className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-200">
                        PiP
                      </span>
                    </button>

                    {/* 6. End Call */}
                    <button
                      type="button"
                      onClick={() => void endActiveCall('ended')}
                      aria-label="End call"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-rose-600 text-white group-hover:bg-rose-700 flex items-center justify-center shadow-lg transition-colors">
                        <PhoneOff className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-bold text-rose-300">
                        End
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isProximityNear &&
              activeCall?.mode === 'audio' &&
              audioRouteMode === 'earpiece' && (
                <div
                  aria-hidden="true"
                  className="fixed inset-0 z-[20000] bg-black select-none touch-none"
                />
              )}
          </>,
          document.body
        )}

      {/* First-Install Battery Optimization Onboarding Modal (Android APK) */}
      {canPortal &&
        loggedInCustomer &&
        batterySetupModalOpen &&
        !batteryOptIgnored &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Enable unrestricted battery"
            onClick={() => setBatterySetupModalOpen(false)}
            className="fixed inset-0 z-[10018] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-center text-[#0F4C5C] shrink-0">
                  <BatteryCharging className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#111b21]">
                    Keep Calls &amp; Messages Active
                  </h3>
                  <p className="text-xs text-[#667781]">
                    Recommended on first setup
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#374151] leading-relaxed">
                Allow GG MESSAGE to run without battery restrictions so incoming audio/video calls and new message alerts arrive instantly even when your screen is locked or the app is closed.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    requestIgnoreBatteryOptimization();
                    window.setTimeout(() => {
                      const ignored = isBatteryOptimizationIgnored();
                      setBatteryOptIgnored(ignored);
                      if (ignored) {
                        setBatterySetupModalOpen(false);
                      }
                    }, 900);
                  }}
                  className="w-full rounded-xl bg-[#0F4C5C] px-4 py-3 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
                >
                  Allow Unrestricted Battery
                </button>
                <button
                  type="button"
                  onClick={() => setBatterySetupModalOpen(false)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-xs font-semibold text-[#54656f] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Photo Lightbox Preview */}
      {canPortal &&
        lightboxMedia &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() =>
              stepBackInsideGgMessage(() => setLightboxMedia(null))
            }
            className="fixed inset-0 z-[10015] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() =>
                stepBackInsideGgMessage(() => setLightboxMedia(null))
              }
              aria-label="Close image preview"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/20 text-white hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={getOptimizedMediaUrl(lightboxMedia.url, 'image')}
              alt="Chat attachment preview"
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            />
          </div>,
          document.body
        )}

      {/* Facebook-Style Inspected Peer Profile Modal (From Feed, Friends, Search, Notifications) */}
      {canPortal &&
        inspectedPeer &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="User profile"
            onClick={() => {
              setInspectedPeer(null);
              setConfirmRemoveInspectedConnId(null);
              setConfirmBlockInspectedPeer(false);
            }}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              {(() => {
                const live = directoryById.get(inspectedPeer.id);
                const demoResolved =
                  demoModeEnabled && isDemoEntityId(inspectedPeer.id)
                    ? getDemoProfileById(inspectedPeer.id)
                    : null;
                const peer: CustomerChatPeer = {
                  ...(demoResolved || {}),
                  ...inspectedPeer,
                  ...(live || {}),
                  savedContactName:
                    inspectedPeer.savedContactName || live?.savedContactName,
                };
                const displayName = peer.savedContactName || peer.name;
                const isSavedContact = isMatchedSavedPhoneContact(peer);
                const isLockedFromViewer = Boolean(
                  peer.profileLocked &&
                    peer.id !== myId &&
                    !acceptedFriendIds.has(peer.id)
                );
                const canViewInfo = !isLockedFromViewer && canViewPeerProfileInfo(peer);
                const peerFullPhone = isSavedContact
                  ? peer.fullPhone || peer.normalizedPhone
                  : undefined;
                const isBlockedByMe = myBlockedIdsSet.has(peer.id);
                const isBlockedAny = twoWayBlockedIdSet.has(peer.id);
                const presence = formatPeerLastSeen(peer, presenceNowMs);
                const conn = getConnectionForPeer(peer.id);
                const isBusy = connectionBusyPeerId === peer.id;
                const visiblePeerFriends = isBlockedAny || isLockedFromViewer
                  ? []
                  : inspectedPeerFriends
                      .filter((f) => !twoWayBlockedIdSet.has(f.id))
                      .map((f) => sanitizePeerForInspect(f));
                const mutualFriends = visiblePeerFriends.filter(
                  (f) => f.id !== myId && acceptedFriendIds.has(f.id)
                );
                const baseMergedPostsForPeer = mergedFeedPosts.filter(
                  (p) => p.authorId === peer.id
                );
                const combinedPostsMap = new Map<string, GgFeedPost>();
                for (const p of baseMergedPostsForPeer) {
                  combinedPostsMap.set(p.id, p);
                }
                if (
                  !isDemoEntityId(peer.id) ||
                  baseMergedPostsForPeer.length === 0
                ) {
                  for (const p of inspectedPeerAuthorPosts) {
                    if (p.authorId === peer.id && !combinedPostsMap.has(p.id)) {
                      combinedPostsMap.set(p.id, p);
                    }
                  }
                }
                const peerPosts = isBlockedAny
                  ? []
                  : Array.from(combinedPostsMap.values())
                      .filter((p) => {
                        const priv = p.privacy || 'contacts';
                        if (isLockedFromViewer) {
                          return !p.isDemo && priv === 'public';
                        }
                        if (priv === 'only_me') return peer.id === myId;
                        if (priv === 'public') return true;
                        if (priv === 'friends') {
                          return peer.id === myId || acceptedFriendIds.has(peer.id);
                        }
                        return (
                          peer.id === myId ||
                          Boolean(p.isDemo) ||
                          isSavedContact ||
                          acceptedFriendIds.has(peer.id)
                        );
                      })
                      .sort(
                        (a, b) =>
                          Date.parse(b.createdAt || '') -
                          Date.parse(a.createdAt || '')
                      );

                return (
                  <>
                    <div className="shrink-0 px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-sm font-bold text-[#111b21] truncate">
                          {displayName}
                        </h3>
                        {peer.kycVerified && <GgVerifiedBlueTick size={14} />}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedPeer(null);
                          setConfirmRemoveInspectedConnId(null);
                          setConfirmBlockInspectedPeer(false);
                        }}
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer shrink-0"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto pb-6">
                      {/* Cover Photo */}
                      <div className="h-36 w-full bg-gradient-to-br from-[#0F4C5C] via-[#155E75] to-[#0F172A] overflow-hidden">
                        {peer.coverPhotoDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxMedia({
                                url: peer.coverPhotoDataUrl!,
                                type: 'image',
                              })
                            }
                            className="w-full h-full block cursor-pointer"
                          >
                            <img
                              src={getOptimizedMediaUrl(
                                peer.coverPhotoDataUrl,
                                'image'
                              )}
                              alt={`${displayName} cover`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                      </div>

                      <div className="px-4 sm:px-5 space-y-3.5">
                        <div className="-mt-11 flex items-end justify-between gap-2">
                          <div className="rounded-full ring-4 ring-white bg-white">
                            <CustomerAvatar
                              photoDataUrl={peer.profilePhotoDataUrl}
                              name={displayName}
                              size={84}
                              showOnlineDot={presence.online}
                              onClick={() =>
                                setProfilePhotoLightbox({
                                  photoDataUrl: peer.profilePhotoDataUrl,
                                  name: displayName,
                                  subtitle:
                                    peerFullPhone ||
                                    formatGgHandle(
                                      peer.ggHandle,
                                      peer.name,
                                      peer.id
                                    ),
                                })
                              }
                              ariaLabel={`View ${displayName} profile photo`}
                            />
                          </div>

                          {/* Friend Request + Block Controls */}
                          <div className="pt-11 flex items-center gap-1.5 flex-wrap justify-end">
                            {!isBlockedAny &&
                              (!conn ? (
                                (peer.isDemo || isDemoEntityId(peer.id)) &&
                                demoPendingFriendIds.has(peer.id) ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCancelDemoFriendRequest(peer)
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#475569] cursor-pointer"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>Cancel Request</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleSendFriendRequest(peer)}
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-50"
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>Add Friend</span>
                                  </button>
                                )
                              ) : conn.status === 'pending' &&
                                conn.requesterId === myId ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleCancelOrRemoveConnection(
                                      conn,
                                      displayName
                                    )
                                  }
                                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#475569] cursor-pointer"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Cancel Request</span>
                                </button>
                              ) : conn.status === 'pending' &&
                                conn.receiverId === myId ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleRespondConnection(
                                        conn,
                                        'accepted',
                                        peer
                                      )
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-[#0F4C5C] px-3 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Accept</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleRespondConnection(
                                        conn,
                                        'rejected',
                                        peer
                                      )
                                    }
                                    className="min-h-[38px] rounded-xl border border-[#D1D5DB] px-2.5 text-xs font-semibold text-[#54656f] cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </div>
                              ) : confirmRemoveInspectedConnId === conn.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCancelOrRemoveConnection(
                                        conn,
                                        displayName
                                      )
                                    }
                                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                    <span>Unfriend</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveInspectedConnId(null)}
                                    className="min-h-[36px] rounded-xl border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#54656f] cursor-pointer"
                                  >
                                    Keep
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveInspectedConnId(conn.id)}
                                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 text-xs font-bold text-[#047857] cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Friends</span>
                                </button>
                              ))}

                            {isBlockedByMe ? (
                              <button
                                type="button"
                                disabled={blockingBusyPeerId === peer.id}
                                onClick={() =>
                                  void handleUnblockPeerById(peer.id, displayName)
                                }
                                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#BE123C] bg-[#FFF1F2] px-3 text-xs font-bold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer disabled:opacity-50"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>
                                  {blockingBusyPeerId === peer.id
                                    ? 'Updating...'
                                    : 'Unblock'}
                                </span>
                              </button>
                            ) : confirmBlockInspectedPeer ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={blockingBusyPeerId === peer.id}
                                  onClick={() => {
                                    setConfirmBlockInspectedPeer(false);
                                    void handleBlockPeerById(peer.id, displayName);
                                  }}
                                  className="min-h-[36px] rounded-xl bg-[#BE123C] px-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                                >
                                  Confirm Block
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmBlockInspectedPeer(false)}
                                  className="min-h-[36px] rounded-xl border border-[#E5E7EB] px-2 text-xs font-semibold text-[#54656f] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmBlockInspectedPeer(true)}
                                title="Block user"
                                aria-label={`Block ${displayName}`}
                                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-2.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Block</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-lg font-bold text-[#111b21]">
                              {displayName}
                            </h4>
                            {peer.kycVerified && <GgVerifiedBlueTick size={16} />}
                            {mutualFriends.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] border border-[#99F6E4] px-2 py-0.5 text-[10px] font-bold text-[#0F4C5C]">
                                <Users className="w-3 h-3" />
                                <span>{mutualFriends.length} mutual</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="font-bold text-[#0F4C5C]">
                              {formatGgHandle(peer.ggHandle, peer.name, peer.id)}
                            </span>
                            {peerFullPhone && (
                              <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#111b21]">
                                <Phone className="w-3 h-3 text-[#0F4C5C]" />
                                <span>{peerFullPhone}</span>
                              </span>
                            )}
                          </div>
                          {peer.bio && (
                            <p className="text-xs text-[#334155] leading-relaxed pt-1">
                              {peer.bio}
                            </p>
                          )}
                        </div>

                        {canViewInfo ? (
                          (peer.birthday ||
                            peer.age ||
                            peer.country ||
                            peer.district ||
                            peer.roleType ||
                            peer.schoolName ||
                            peer.workTitle ||
                            peer.workplace ||
                            peer.education ||
                            peer.city ||
                            peer.hometown) && (
                            <div className="space-y-1 text-xs text-[#54656f] pt-1">
                              {peer.birthday && (
                                <div className="flex items-center gap-2">
                                  <User className="w-3.5 h-3.5 text-[#E14D7C] shrink-0" />
                                  <span>
                                    {(() => {
                                      const ts = Date.parse(peer.birthday);
                                      const formatted = Number.isFinite(ts)
                                        ? new Date(ts).toLocaleDateString('en-US', {
                                            month: 'long',
                                            day: 'numeric',
                                            year: 'numeric',
                                          })
                                        : peer.birthday;
                                      return peer.age
                                        ? `${formatted} (Age: ${peer.age})`
                                        : formatted;
                                    })()}
                                  </span>
                                </div>
                              )}
                              {!peer.birthday && peer.age && (
                                <div className="flex items-center gap-2">
                                  <User className="w-3.5 h-3.5 text-[#E14D7C] shrink-0" />
                                  <span>{peer.age} years old</span>
                                </div>
                              )}
                              {peer.roleType === 'student' &&
                                (peer.schoolName || peer.education) && (
                                  <div className="flex items-center gap-2">
                                    <GraduationCap className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                    <span>
                                      Student at {peer.schoolName || peer.education}
                                    </span>
                                  </div>
                                )}
                              {peer.roleType === 'working' &&
                                (peer.workTitle || peer.workplace) && (
                                  <div className="flex items-center gap-2">
                                    <Briefcase className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                    <span>
                                      {peer.workTitle || peer.workplace}
                                    </span>
                                  </div>
                                )}
                              {!peer.roleType && peer.workplace && (
                                <div className="flex items-center gap-2">
                                  <Briefcase className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                  <span>Works at {peer.workplace}</span>
                                </div>
                              )}
                              {!peer.roleType && peer.education && (
                                <div className="flex items-center gap-2">
                                  <GraduationCap className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                  <span>Studied at {peer.education}</span>
                                </div>
                              )}
                              {(peer.district ||
                                peer.country ||
                                peer.city ||
                                peer.state) && (
                                <div className="flex items-center gap-2">
                                  <MapPin className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                  <span>
                                    Lives in{' '}
                                    {[
                                      peer.district || peer.city,
                                      peer.state,
                                      peer.country,
                                    ]
                                      .filter(Boolean)
                                      .join(', ')}
                                  </span>
                                </div>
                              )}
                              {peer.hometown && (
                                <div className="flex items-center gap-2">
                                  <Home className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                                  <span>From {peer.hometown}</span>
                                </div>
                              )}
                            </div>
                          )
                        ) : (
                          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 flex items-center gap-2 text-xs text-[#64748B]">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Personal profile details hidden by user&apos;s privacy setting
                            </span>
                          </div>
                        )}

                        {/* Message / Audio / Video Action Row */}
                        {isBlockedAny ? (
                          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C] text-center">
                            {isBlockedByMe
                              ? `You blocked ${displayName}. Unblock to message, call, or view posts.`
                              : 'Messaging, calls, and social updates are unavailable for this account.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedPeer(null);
                                void handleOpenDirectChat(peer);
                              }}
                              className="min-h-[42px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4" />
                              <span>Message</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedPeer(null);
                                void startOutgoingCall('audio', peer);
                              }}
                              className="min-h-[42px] rounded-xl border border-[#0F4C5C]/25 bg-[#F0FDFA] text-[#0F4C5C] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Phone className="w-4 h-4" />
                              <span>Audio</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedPeer(null);
                                void startOutgoingCall('video', peer);
                              }}
                              className="min-h-[42px] rounded-xl border border-[#0F4C5C]/25 bg-[#F0FDFA] text-[#0F4C5C] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Video className="w-4 h-4" />
                              <span>Video</span>
                            </button>
                          </div>
                        )}

                        {/* Mutual Friends & Peer's Friends List */}
                        {!isBlockedAny && (
                          <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#111b21]">
                                {isLockedFromViewer
                                  ? 'Friends'
                                  : `Friends (${visiblePeerFriends.length})`}
                              </span>
                              {mutualFriends.length > 0 && (
                                <span className="text-[11px] font-semibold text-[#0F4C5C]">
                                  {mutualFriends.length} mutual friend
                                  {mutualFriends.length > 1 ? 's' : ''}
                                </span>
                              )}
                            </div>

                            {isLockedFromViewer ? (
                              <div className="rounded-xl border border-[#F4D8E3] bg-[#FFF8FA] p-3 flex items-center gap-2 text-[11px] text-[#54656f]">
                                <Lock className="w-3.5 h-3.5 text-[#E14D7C] shrink-0" />
                                <span>
                                  {displayName} locked their profile. Only accepted friends can see their friends list.
                                </span>
                              </div>
                            ) : inspectedPeerFriendsLoading &&
                              visiblePeerFriends.length === 0 ? (
                              <div className="flex items-center gap-2 text-xs text-[#667781] py-2">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F4C5C]" />
                                <span>Loading friends...</span>
                              </div>
                            ) : visiblePeerFriends.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-3 text-center text-[11px] text-[#667781]">
                                No friends listed yet.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {mutualFriends.length > 0 && (
                                  <div className="rounded-xl border border-[#CCFBF1] bg-[#F0FDFA]/70 p-2.5 space-y-1.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#0F4C5C]">
                                      Mutual Friends ({mutualFriends.length})
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {mutualFriends.slice(0, 8).map((mf) => (
                                        <button
                                          key={`mutual-${mf.id}`}
                                          type="button"
                                          onClick={() => {
                                            setConfirmRemoveInspectedConnId(null);
                                            setConfirmBlockInspectedPeer(false);
                                            setInspectedPeer(
                                              sanitizePeerForInspect(mf)
                                            );
                                          }}
                                          className="inline-flex items-center gap-1.5 rounded-full border border-[#99F6E4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111b21] hover:bg-[#CCFBF1] cursor-pointer"
                                        >
                                          <CustomerAvatar
                                            photoDataUrl={mf.profilePhotoDataUrl}
                                            name={mf.savedContactName || mf.name}
                                            size={20}
                                          />
                                          <span className="truncate max-w-[110px]">
                                            {mf.savedContactName || mf.name}
                                          </span>
                                          {mf.kycVerified && (
                                            <GgVerifiedBlueTick size={11} />
                                          )}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="grid grid-cols-2 gap-2">
                                  {visiblePeerFriends.slice(0, 16).map((fp) => {
                                    const isSelfItem = fp.id === myId;
                                    const fpConn = isSelfItem ? undefined : getConnectionForPeer(fp.id);
                                    const fpLabel = isSelfItem
                                      ? `${fp.name} (You)`
                                      : fp.savedContactName || fp.name;
                                    return (
                                      <div
                                        key={`peer-fr-${fp.id}`}
                                        className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-2 flex items-center justify-between gap-2"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setConfirmRemoveInspectedConnId(null);
                                            setConfirmBlockInspectedPeer(false);
                                            if (isSelfItem) {
                                              setInspectedPeer(null);
                                              setBottomTab('tools');
                                              return;
                                            }
                                            setInspectedPeer(
                                              sanitizePeerForInspect(fp)
                                            );
                                          }}
                                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                        >
                                          <CustomerAvatar
                                            photoDataUrl={fp.profilePhotoDataUrl}
                                            name={fp.savedContactName || fp.name}
                                            size={32}
                                          />
                                          <div className="min-w-0">
                                            <div className="flex items-center gap-1 min-w-0">
                                              <span className="text-[11px] font-bold text-[#111b21] truncate">
                                                {fpLabel}
                                              </span>
                                              {fp.kycVerified && (
                                                <GgVerifiedBlueTick size={11} />
                                              )}
                                            </div>
                                            <div className="text-[10px] text-[#667781] truncate">
                                              {isSelfItem
                                                ? 'Your profile'
                                                : acceptedFriendIds.has(fp.id)
                                                  ? 'Mutual friend'
                                                  : fpConn?.status === 'pending'
                                                    ? 'Pending'
                                                    : 'Tap to view'}
                                            </div>
                                          </div>
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Peer's Posts & Reels */}
                        {!isBlockedAny && (
                          <div className="pt-2 border-t border-[#F1F5F9] space-y-2.5">
                            <div className="text-xs font-bold text-[#111b21]">
                              Posts &amp; Reels ({peerPosts.length})
                            </div>
                            {peerPosts.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-center text-xs text-[#667781]">
                                No posts visible right now.
                              </div>
                            ) : (
                              peerPosts.map((post) => {
                                const rxCount = Object.keys(
                                  post.reactionsByUser || {}
                                ).length || (post.likedByIds || []).length;
                                const cmCount = Number(post.commentsCount) || 0;
                                return (
                                  <div
                                    key={`peer-prof-post-${post.id}`}
                                    className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden"
                                  >
                                    {post.text && (
                                      <p className="p-3 text-xs text-[#111b21] whitespace-pre-wrap">
                                        {post.text}
                                      </p>
                                    )}
                                    {post.mediaUrl && post.kind === 'photo' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxMedia({
                                            url: post.mediaUrl!,
                                            type: 'image',
                                          })
                                        }
                                        className="block w-full cursor-pointer"
                                      >
                                        <img
                                          src={getOptimizedMediaUrl(
                                            post.mediaUrl,
                                            'image'
                                          )}
                                          alt={displayName}
                                          referrerPolicy="no-referrer"
                                          className="w-full max-h-60 object-cover"
                                        />
                                      </button>
                                    )}
                                    {post.mediaUrl &&
                                      (post.kind === 'reel' ||
                                        post.mediaType === 'video') && (
                                        <video
                                          src={getOptimizedMediaUrl(
                                            post.mediaUrl,
                                            'video'
                                          )}
                                          controls
                                          playsInline
                                          preload="metadata"
                                          className="w-full max-h-72 bg-slate-950 object-contain"
                                        />
                                      )}
                                    {(rxCount > 0 || cmCount > 0) && (
                                      <div className="px-3 py-2 border-t border-[#F1F5F9] flex items-center gap-4 text-[11px] font-semibold text-[#64748B]">
                                        {rxCount > 0 && (
                                          <span className="inline-flex items-center gap-1">
                                            <Heart className="w-3.5 h-3.5 text-rose-500" />
                                            <span>{rxCount}</span>
                                          </span>
                                        )}
                                        {cmCount > 0 && (
                                          <span className="inline-flex items-center gap-1">
                                            <MessageCircle className="w-3.5 h-3.5 text-[#0F4C5C]" />
                                            <span>{cmCount}</span>
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body
        )}

      {/* Messenger-style Floating Draggable Chat Heads */}
      {typeof document !== 'undefined' &&
        floatingChatHeads.length > 0 &&
        callPhase === 'idle' &&
        createPortal(
          <GgChatHead
            heads={floatingChatHeads}
            onOpenHead={(head) => {
              setFloatingChatHeads((prev) =>
                prev.filter((h) => h.threadId !== head.threadId)
              );
              void handleOpenDirectChat(head.peer);
            }}
            onDismissHead={(threadId) =>
              setFloatingChatHeads((prev) =>
                prev.filter((h) => h.threadId !== threadId)
              )
            }
            onDismissAll={() => setFloatingChatHeads([])}
          />,
          document.body
        )}

      {/* Full-Screen Profile Photo Lightbox */}
      <ProfilePhotoLightbox
        open={Boolean(profilePhotoLightbox)}
        photoDataUrl={profilePhotoLightbox?.photoDataUrl}
        name={profilePhotoLightbox?.name}
        subtitle={profilePhotoLightbox?.subtitle}
        onClose={() =>
          stepBackInsideGgMessage(() => setProfilePhotoLightbox(null))
        }
      />
    </div>
  );
};
