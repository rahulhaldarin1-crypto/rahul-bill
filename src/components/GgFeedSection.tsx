import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Eye,
  Globe,
  Heart,
  Home,
  Image as ImageIcon,
  Loader2,
  Lock,
  Menu,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Music,
  Newspaper,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  Reply,
  RotateCcw,
  Scissors,
  Search,
  Send,
  Share2,
  Smile,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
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
  GgConnectionRecord,
  GgFeedComment,
  GgFeedPost,
  GgFeedPostKind,
  GgFeedPostPrivacy,
  GgNotification,
  GgReactionType,
  GgStory,
  GgStoryMediaType,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  DEFAULT_STORY_AUDIO_CLIP_SEC,
  MAX_DIRECT_AUDIO_UPLOAD_BYTES,
  MAX_STORY_AUDIO_CLIP_SEC,
  MIN_STORY_AUDIO_CLIP_SEC,
  formatAudioTimestamp,
  readAudioFileMetadata,
  trimAudioSegmentToWavFile,
} from '../utils/audioTrimmer';
import {
  dataUrlToFile,
  formatGgHandle,
  resizeImageFileToDataUrl,
} from '../utils/calculations';
import {
  getOptimizedMediaUrl,
  uploadAudioToCloudinary,
  uploadMediaToCloudinary,
} from '../utils/cloudinary';
import { extractCoreSubscriberDigits, formatPeerLastSeen } from '../utils/ggPresence';
import { getDemoPostSampleComments, isDemoEntityId } from '../utils/ggDemoPool';
import { compressVideoFile } from '../utils/videoCompressor';
import { CustomerAvatar, GgVerifiedBlueTick } from './CustomerAvatar';

const FEED_REACTION_CHOICES: Array<{
  id: GgReactionType;
  emoji: string;
  label: string;
  colorClass: string;
}> = [
  { id: 'like', emoji: '👍', label: 'Like', colorClass: 'text-[#E14D7C]' },
  { id: 'love', emoji: '❤️', label: 'Love', colorClass: 'text-rose-600' },
  { id: 'haha', emoji: '😂', label: 'Haha', colorClass: 'text-amber-600' },
  { id: 'wow', emoji: '😮', label: 'Wow', colorClass: 'text-amber-600' },
  { id: 'sad', emoji: '😢', label: 'Sad', colorClass: 'text-sky-600' },
];

const FEED_REACTION_BY_ID: Record<
  GgReactionType,
  { emoji: string; label: string; colorClass: string }
> = {
  like: { emoji: '👍', label: 'Like', colorClass: 'text-[#E14D7C]' },
  love: { emoji: '❤️', label: 'Love', colorClass: 'text-rose-600' },
  haha: { emoji: '😂', label: 'Haha', colorClass: 'text-amber-600' },
  wow: { emoji: '😮', label: 'Wow', colorClass: 'text-amber-600' },
  sad: { emoji: '😢', label: 'Sad', colorClass: 'text-sky-600' },
};

const FEED_PRIVACY_LABELS: Record<GgFeedPostPrivacy, string> = {
  public: 'Public',
  friends: 'Friends',
  contacts: 'Contacts',
  only_me: 'Only Me',
};

function toPublicSafePeer(peer: CustomerChatPeer): CustomerChatPeer {
  return {
    ...peer,
    fullPhone: undefined,
    normalizedPhone: undefined,
    phoneTail: undefined,
    isSavedContact: false,
  };
}

export type GgFeedSubTab = 'feed' | 'friends' | 'videos' | 'notifications';

interface GgFeedSectionProps {
  loggedInCustomer: Client;
  stories: GgStory[];
  posts: GgFeedPost[];
  peersById: Map<string, CustomerChatPeer>;
  matchedContactsList: CustomerChatPeer[];
  suggestedPeers?: CustomerChatPeer[];
  demoPendingFriendIds?: Set<string>;
  onCancelDemoFriendRequest?: (peer: CustomerChatPeer) => void;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  connections: GgConnectionRecord[];
  notifications: GgNotification[];
  blockedIds?: Set<string>;
  acceptedFriendIds?: Set<string>;
  savedContactIds?: Set<string>;
  busyPeerId: string | null;
  exactPhoneSearchStatus: 'idle' | 'searching' | 'found' | 'not_found';
  exactPhoneMatchPeer: CustomerChatPeer | null;
  remoteSearchPeers?: CustomerChatPeer[];
  remoteSearchLoading?: boolean;
  searchText: string;
  onSearchTextChange?: (value: string) => void;
  totalChatUnreadCount?: number;
  onSwitchToChats?: () => void;
  onOpenGroups?: () => void;
  onOpenOverflowMenu?: () => void;
  addStoryTriggerNonce?: number;
  activeSubTab?: GgFeedSubTab;
  onSubTabChange?: (tab: GgFeedSubTab) => void;
  focusPostAction?: {
    postId: string;
    openComments?: boolean;
    nonce: number;
  } | null;
  closeOverlaysSignal: number;
  onOverlayOpenChange: (hasOpen: boolean) => void;
  onOpenContactsDirectory: () => void;
  onOpenPeerChat: (peer: CustomerChatPeer) => void;
  onStartPeerCall: (peer: CustomerChatPeer, mode: GgCallMode) => void;
  onInspectPeerProfile: (peer: CustomerChatPeer) => void;
  onSendFriendRequest: (peer: CustomerChatPeer) => void;
  onRespondFriendRequest: (
    conn: GgConnectionRecord,
    decision: 'accepted' | 'rejected',
    peer?: CustomerChatPeer
  ) => void;
  onCancelOrRemoveFriend: (conn: GgConnectionRecord, peerName: string) => void;
  onOpenMediaLightbox: (media: {
    url: string;
    type: 'image' | 'video';
    caption?: string;
  }) => void;
  onToast: (message: string) => void;
}

interface StoryAuthorGroup {
  authorId: string;
  displayName: string;
  avatarUrl?: string;
  kycVerified?: boolean;
  stories: GgStory[];
  hasUnseen: boolean;
  latestCreatedAt: string;
}

function formatRelativeTime(iso?: string, nowMs = Date.now()): string {
  if (!iso) return 'Just now';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function formatBytesShort(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationBadge(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

const FeedReelPlayer: React.FC<{
  mediaUrl: string;
  muted: boolean;
  durationSec?: number;
  onToggleMute: () => void;
}> = ({ mediaUrl, muted, durationSec, onToggleMute }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (vid) {
      vid.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!el || !vid || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.62) {
            void vid
              .play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          } else {
            vid.pause();
            setIsPlaying(false);
          }
        }
      },
      { threshold: [0.25, 0.65, 0.9] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [mediaUrl]);

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[360px] mx-auto aspect-[9/16] max-h-[540px] rounded-2xl overflow-hidden bg-slate-950 shadow-sm"
    >
      <video
        ref={videoRef}
        src={getOptimizedMediaUrl(mediaUrl, 'video')}
        loop
        muted={muted}
        playsInline
        preload="metadata"
        onClick={handleTogglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="w-full h-full object-cover cursor-pointer"
      />

      {/* Subtle top-left Reels indicator */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-lg bg-black/55 backdrop-blur-xs px-2.5 py-1 text-[11px] font-semibold text-white">
        <Clapperboard className="w-3.5 h-3.5" />
        <span>Reel</span>
        {durationSec ? (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{formatDurationBadge(durationSec)}</span>
          </>
        ) : null}
      </div>

      {/* Center Play/Pause overlay when paused */}
      {!isPlaying && (
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label="Play reel"
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-xs hover:bg-black/75 transition-colors cursor-pointer"
        >
          <Play className="w-7 h-7 fill-white ml-0.5" />
        </button>
      )}

      {/* Bottom-right Mute / Unmute */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
        aria-label={muted ? 'Unmute reel' : 'Mute reel'}
        className="absolute bottom-3 right-3 min-h-[40px] min-w-[40px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
      >
        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>
    </div>
  );
};

export const GgFeedSection: React.FC<GgFeedSectionProps> = ({
  loggedInCustomer,
  stories,
  posts,
  peersById,
  matchedContactsList,
  suggestedPeers = [],
  demoPendingFriendIds,
  onCancelDemoFriendRequest,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  connections,
  notifications,
  blockedIds,
  acceptedFriendIds,
  savedContactIds,
  busyPeerId,
  exactPhoneSearchStatus,
  exactPhoneMatchPeer,
  remoteSearchPeers = [],
  remoteSearchLoading = false,
  searchText,
  onSearchTextChange,
  totalChatUnreadCount = 0,
  onSwitchToChats,
  onOpenGroups,
  onOpenOverflowMenu,
  addStoryTriggerNonce,
  activeSubTab,
  onSubTabChange,
  focusPostAction,
  closeOverlaysSignal,
  onOverlayOpenChange,
  onOpenContactsDirectory,
  onOpenPeerChat,
  onStartPeerCall,
  onInspectPeerProfile,
  onSendFriendRequest,
  onRespondFriendRequest,
  onCancelOrRemoveFriend,
  onOpenMediaLightbox,
  onToast,
}) => {
  const myId = loggedInCustomer.id;
  const isMyKycVerified = Boolean(loggedInCustomer.kycVerified && loggedInCustomer.kycEmail);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [internalSubTab, setInternalSubTab] = useState<GgFeedSubTab>('feed');
  const feedSubTab: GgFeedSubTab = activeSubTab || internalSubTab;
  const setFeedSubTab = useCallback(
    (next: GgFeedSubTab) => {
      setInternalSubTab(next);
      onSubTabChange?.(next);
    },
    [onSubTabChange]
  );
  const [feedFilter, setFeedFilter] = useState<'all' | 'reels' | 'photos'>('all');
  const [feedSearchOpen, setFeedSearchOpen] = useState(false);
  const [quickAddMenuOpen, setQuickAddMenuOpen] = useState(false);
  const [dismissedPostIds, setDismissedPostIds] = useState<Set<string>>(() => new Set());
  const [postMenuId, setPostMenuId] = useState<string | null>(null);
  const [reelsMuted, setReelsMuted] = useState(true);
  const [confirmRemoveConnId, setConfirmRemoveConnId] = useState<string | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  // Story Composer State
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyDraftFile, setStoryDraftFile] = useState<File | null>(null);
  const [storyDraftType, setStoryDraftType] = useState<GgStoryMediaType>('image');
  const [storyDraftPreviewUrl, setStoryDraftPreviewUrl] = useState('');
  const [storyCaption, setStoryCaption] = useState('');
  const [storyAudioFile, setStoryAudioFile] = useState<File | null>(null);
  const [storyAudioPreviewUrl, setStoryAudioPreviewUrl] = useState('');
  const [storyAudioTitle, setStoryAudioTitle] = useState('');
  const [storyAudioDurationSec, setStoryAudioDurationSec] = useState(0);
  const [storyAudioStartSec, setStoryAudioStartSec] = useState(0);
  const [storyAudioEndSec, setStoryAudioEndSec] = useState(0);
  const [storyAudioPreviewPlaying, setStoryAudioPreviewPlaying] = useState(false);
  const [storyAudioPreviewTimeSec, setStoryAudioPreviewTimeSec] = useState(0);
  const [storyAudioLoading, setStoryAudioLoading] = useState(false);
  const [storyBusyStage, setStoryBusyStage] = useState<string>('');
  const [storyBusyPct, setStoryBusyPct] = useState<number>(0);
  const [storyError, setStoryError] = useState<string>('');
  const storyFileInputRef = useRef<HTMLInputElement | null>(null);
  const storyAudioInputRef = useRef<HTMLInputElement | null>(null);
  const storyPreviewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Story Fullscreen Viewer State
  const [viewerAuthorId, setViewerAuthorId] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number>(0);
  const [viewerPaused, setViewerPaused] = useState(false);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [viewerProgressPct, setViewerProgressPct] = useState(0);
  const [viewerReplyText, setViewerReplyText] = useState('');
  const [viewerReplySending, setViewerReplySending] = useState(false);
  const [viewersListOpen, setViewersListOpen] = useState(false);
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<string | null>(null);
  const [storyAudioError, setStoryAudioError] = useState<string | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);
  const storyAudioRef = useRef<HTMLAudioElement | null>(null);

  // Feed Post / Reel Composer State
  const [postComposerOpen, setPostComposerOpen] = useState(false);
  const [postDraftKind, setPostDraftKind] = useState<GgFeedPostKind>('text');
  const [postDraftPrivacy, setPostDraftPrivacy] =
    useState<GgFeedPostPrivacy>('friends');
  const [postDraftText, setPostDraftText] = useState('');
  const [postDraftFile, setPostDraftFile] = useState<File | null>(null);
  const [postDraftPreviewUrl, setPostDraftPreviewUrl] = useState('');
  const [postMediaStats, setPostMediaStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    width?: number;
    height?: number;
    durationSec?: number;
  } | null>(null);
  const [postBusyStage, setPostBusyStage] = useState('');
  const [postBusyPct, setPostBusyPct] = useState(0);
  const [postError, setPostError] = useState('');
  const postPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const postReelInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Post Modal State
  const [editingPost, setEditingPost] = useState<GgFeedPost | null>(null);
  const [editPostText, setEditPostText] = useState('');
  const [editPostPrivacy, setEditPostPrivacy] =
    useState<GgFeedPostPrivacy>('friends');
  const [savingEditPost, setSavingEditPost] = useState(false);

  // Feed Post Interaction States
  const [likingPostIds, setLikingPostIds] = useState<Record<string, boolean>>({});
  const [reactionTrayPostId, setReactionTrayPostId] = useState<string | null>(null);
  const [likesModalPost, setLikesModalPost] = useState<GgFeedPost | null>(null);
  const [hydratedReactorPeers, setHydratedReactorPeers] = useState<
    Record<string, CustomerChatPeer>
  >({});
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  // Comments Drawer State
  const [commentsPost, setCommentsPost] = useState<GgFeedPost | null>(null);
  const [commentsList, setCommentsList] = useState<GgFeedComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentSending, setCommentSending] = useState(false);
  const [replyToComment, setReplyToComment] = useState<{
    id: string;
    authorName: string;
  } | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(
    null
  );
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  // Share-to-Chat Sheet State
  const [sharePost, setSharePost] = useState<GgFeedPost | null>(null);
  const [sharingToPeerId, setSharingToPeerId] = useState<string | null>(null);

  // Local state for non-operated showcase items (zero Firestore writes)
  const [demoViewedStoryIds, setDemoViewedStoryIds] = useState<Set<string>>(
    () => new Set()
  );
  const [demoPostReactionOverrides, setDemoPostReactionOverrides] = useState<
    Record<string, GgReactionType | null>
  >({});
  const [demoPostCommentsMap, setDemoPostCommentsMap] = useState<
    Record<string, GgFeedComment[]>
  >({});

  // Periodically refresh nowMs so 24h expiry & relative timestamps stay live
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Notify parent when any Feed modal/viewer is open (for Android back button)
  const hasAnyOverlayOpen = Boolean(
    viewerAuthorId ||
      storyComposerOpen ||
      postComposerOpen ||
      commentsPost ||
      sharePost ||
      editingPost ||
      likesModalPost
  );

  useEffect(() => {
    onOverlayOpenChange(hasAnyOverlayOpen);
  }, [hasAnyOverlayOpen, onOverlayOpenChange]);

  useEffect(() => {
    if (!addStoryTriggerNonce) return;
    setFeedSubTab('feed');
    window.setTimeout(() => {
      storyFileInputRef.current?.click();
    }, 60);
  }, [addStoryTriggerNonce, setFeedSubTab]);

  // Close all Feed overlays when Android/browser back closes inbox modals
  useEffect(() => {
    if (closeOverlaysSignal === 0) return;
    if (storyAudioRef.current) {
      storyAudioRef.current.pause();
    }
    if (storyPreviewAudioRef.current) {
      storyPreviewAudioRef.current.pause();
    }
    setStoryAudioPreviewPlaying(false);
    setViewerAuthorId(null);
    setViewersListOpen(false);
    setStoryComposerOpen(false);
    setPostComposerOpen(false);
    setCommentsPost(null);
    setSharePost(null);
    setEditingPost(null);
    setLikesModalPost(null);
    setPostMenuId(null);
    setQuickAddMenuOpen(false);
  }, [closeOverlaysSignal]);

  // Stop composer audio preview whenever the Story Composer closes
  useEffect(() => {
    if (!storyComposerOpen && storyPreviewAudioRef.current) {
      storyPreviewAudioRef.current.pause();
      setStoryAudioPreviewPlaying(false);
    }
  }, [storyComposerOpen]);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (storyDraftPreviewUrl) URL.revokeObjectURL(storyDraftPreviewUrl);
    };
  }, [storyDraftPreviewUrl]);

  useEffect(() => {
    return () => {
      if (storyAudioPreviewUrl) URL.revokeObjectURL(storyAudioPreviewUrl);
    };
  }, [storyAudioPreviewUrl]);

  useEffect(() => {
    return () => {
      if (postDraftPreviewUrl) URL.revokeObjectURL(postDraftPreviewUrl);
    };
  }, [postDraftPreviewUrl]);

  const effectiveFriendIdSet = useMemo(() => {
    if (acceptedFriendIds) return acceptedFriendIds;
    const s = new Set<string>();
    for (const c of connections) {
      if (c.status !== 'accepted') continue;
      const other = c.requesterId === myId ? c.receiverId : c.requesterId;
      if (other && other !== myId) s.add(other);
    }
    return s;
  }, [acceptedFriendIds, connections, myId]);

  const resolveAuthorMeta = useCallback(
    (authorId: string, fallbackName: string, fallbackAvatar?: string) => {
      if (authorId === myId) {
        return {
          name: loggedInCustomer.name || fallbackName || 'You',
          avatar: loggedInCustomer.profilePhotoDataUrl || fallbackAvatar,
          kycVerified: isMyKycVerified,
        };
      }
      const peer = peersById.get(authorId) || hydratedReactorPeers[authorId];
      return {
        name: peer?.savedContactName || peer?.name || fallbackName || 'Contact',
        avatar: peer?.profilePhotoDataUrl || fallbackAvatar,
        kycVerified: Boolean(peer?.kycVerified),
      };
    },
    [
      myId,
      isMyKycVerified,
      loggedInCustomer.name,
      loggedInCustomer.profilePhotoDataUrl,
      peersById,
      hydratedReactorPeers,
    ]
  );

  // Filter strictly active (unexpired 24h) stories and hide blocked authors
  const activeStories = useMemo(() => {
    const nowIso = new Date(nowMs).toISOString();
    return stories
      .filter((s) => String(s.expiresAt || '') > nowIso && !blockedIds?.has(s.authorId))
      .map((s) =>
        (s.isDemo || s.id.startsWith('demo-')) &&
        demoViewedStoryIds.has(s.id) &&
        !(s.viewedByIds || []).includes(myId)
          ? {
              ...s,
              viewedByIds: [...(s.viewedByIds || []), myId],
              viewCount: (Number(s.viewCount) || 0) + 1,
            }
          : s
      );
  }, [stories, nowMs, blockedIds, demoViewedStoryIds, myId]);

  const effectivePosts = useMemo(() => {
    return posts.map((post) => {
      const isDemo =
        Boolean(post.isDemo) ||
        post.id.startsWith('demo-') ||
        isDemoEntityId(post.authorId);
      if (!isDemo) return post;
      const hasOverride = Object.prototype.hasOwnProperty.call(
        demoPostReactionOverrides,
        post.id
      );
      const localComments = demoPostCommentsMap[post.id];
      if (!hasOverride && !localComments) return post;
      let nextPost = post;
      if (hasOverride) {
        const chosen = demoPostReactionOverrides[post.id];
        const baseReactions = { ...(post.reactionsByUser || {}) };
        const baseLiked = (post.likedByIds || []).filter((id) => id !== myId);
        if (chosen) {
          baseReactions[myId] = chosen;
          baseLiked.unshift(myId);
        } else {
          delete baseReactions[myId];
        }
        const prevHadMy =
          Boolean(post.reactionsByUser?.[myId]) ||
          (post.likedByIds || []).includes(myId);
        const delta = chosen && !prevHadMy ? 1 : !chosen && prevHadMy ? -1 : 0;
        nextPost = {
          ...nextPost,
          reactionsByUser: baseReactions,
          likedByIds: baseLiked,
          likesCount: Math.max(0, (Number(post.likesCount) || 0) + delta),
        };
      }
      if (localComments) {
        nextPost = {
          ...nextPost,
          commentsCount:
            (Number(post.commentsCount) || 0) + localComments.length,
        };
      }
      return nextPost;
    });
  }, [posts, demoPostReactionOverrides, demoPostCommentsMap, myId]);

  const { myStoryGroup, contactStoryGroups, allStoryGroups } = useMemo(() => {
    const byAuthor = new Map<string, GgStory[]>();
    for (const s of activeStories) {
      const list = byAuthor.get(s.authorId) || [];
      list.push(s);
      byAuthor.set(s.authorId, list);
    }

    const buildGroup = (authorId: string, list: GgStory[]): StoryAuthorGroup => {
      const sorted = [...list].sort((a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
      );
      const latest = sorted[sorted.length - 1];
      const meta = resolveAuthorMeta(authorId, latest.authorName, latest.authorAvatar);
      const hasUnseen =
        authorId !== myId &&
        sorted.some((st) => !(st.viewedByIds || []).includes(myId));
      return {
        authorId,
        displayName: authorId === myId ? 'Your Story' : meta.name,
        avatarUrl: meta.avatar,
        kycVerified: meta.kycVerified,
        stories: sorted,
        hasUnseen,
        latestCreatedAt: latest.createdAt,
      };
    };

    const mineRaw = byAuthor.get(myId);
    const mine = mineRaw && mineRaw.length > 0 ? buildGroup(myId, mineRaw) : null;

    const others: StoryAuthorGroup[] = [];
    for (const [aid, list] of byAuthor.entries()) {
      if (aid === myId || list.length === 0) continue;
      others.push(buildGroup(aid, list));
    }

    others.sort((a, b) => {
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return String(b.latestCreatedAt).localeCompare(String(a.latestCreatedAt));
    });

    const combined = mine ? [mine, ...others] : others;
    return {
      myStoryGroup: mine,
      contactStoryGroups: others,
      allStoryGroups: combined,
    };
  }, [activeStories, myId, resolveAuthorMeta]);

  const currentViewerGroupIndex = useMemo(() => {
    if (!viewerAuthorId) return -1;
    return allStoryGroups.findIndex((g) => g.authorId === viewerAuthorId);
  }, [viewerAuthorId, allStoryGroups]);

  const currentViewerGroup =
    currentViewerGroupIndex >= 0 ? allStoryGroups[currentViewerGroupIndex] : null;
  const currentViewedStory =
    currentViewerGroup && currentViewerGroup.stories[viewerIndex]
      ? currentViewerGroup.stories[viewerIndex]
      : null;

  // Record view count when opening another user's story
  useEffect(() => {
    if (!currentViewedStory || !myId) return;
    if (currentViewedStory.authorId === myId) return;
    if ((currentViewedStory.viewedByIds || []).includes(myId)) return;
    if (currentViewedStory.isDemo || currentViewedStory.id.startsWith('demo-')) {
      setDemoViewedStoryIds((prev) => {
        if (prev.has(currentViewedStory.id)) return prev;
        const next = new Set(prev);
        next.add(currentViewedStory.id);
        return next;
      });
      return;
    }
    void api.markGgStoryViewed(currentViewedStory.id, myId);
  }, [currentViewedStory, myId]);

  const advanceViewerNext = useCallback(() => {
    if (!currentViewerGroup) {
      setViewerAuthorId(null);
      return;
    }
    if (viewerIndex + 1 < currentViewerGroup.stories.length) {
      setViewerIndex((i) => i + 1);
      setViewerProgressPct(0);
      return;
    }
    const nextGroup = allStoryGroups[currentViewerGroupIndex + 1];
    if (nextGroup) {
      setViewerAuthorId(nextGroup.authorId);
      setViewerIndex(0);
      setViewerProgressPct(0);
    } else {
      setViewerAuthorId(null);
    }
  }, [currentViewerGroup, viewerIndex, allStoryGroups, currentViewerGroupIndex]);

  const advanceViewerPrev = useCallback(() => {
    if (!currentViewerGroup) return;
    if (viewerIndex > 0) {
      setViewerIndex((i) => i - 1);
      setViewerProgressPct(0);
      return;
    }
    const prevGroup = allStoryGroups[currentViewerGroupIndex - 1];
    if (prevGroup) {
      setViewerAuthorId(prevGroup.authorId);
      setViewerIndex(Math.max(0, prevGroup.stories.length - 1));
      setViewerProgressPct(0);
    }
  }, [currentViewerGroup, viewerIndex, allStoryGroups, currentViewerGroupIndex]);

  // Story progress bar & auto-advance timer
  useEffect(() => {
    if (!currentViewedStory || viewerPaused || viewersListOpen) return;

    if (currentViewedStory.mediaType === 'video') {
      const tick = window.setInterval(() => {
        const vid = storyVideoRef.current;
        if (!vid || !vid.duration || !Number.isFinite(vid.duration)) return;
        const pct = Math.min(100, (vid.currentTime / vid.duration) * 100);
        setViewerProgressPct(pct);
      }, 80);
      return () => window.clearInterval(tick);
    }

    const hasTrimRange =
      Boolean(currentViewedStory.audioUrl) &&
      typeof currentViewedStory.audioStartSec === 'number' &&
      typeof currentViewedStory.audioEndSec === 'number' &&
      currentViewedStory.audioEndSec > currentViewedStory.audioStartSec;
    const clipSec = hasTrimRange
      ? currentViewedStory.audioEndSec! - currentViewedStory.audioStartSec!
      : currentViewedStory.durationSec || 0;
    const durationMs =
      currentViewedStory.audioUrl && clipSec > 0
        ? Math.min(30_000, Math.max(5500, Math.round(clipSec * 1000)))
        : 5500;
    const stepMs = 50;
    const startAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startAt;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setViewerProgressPct(pct);
      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        advanceViewerNext();
      }
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [currentViewedStory, viewerPaused, viewersListOpen, advanceViewerNext]);

  // Sync story video play/pause & mute state
  useEffect(() => {
    const vid = storyVideoRef.current;
    if (!vid || !currentViewedStory || currentViewedStory.mediaType !== 'video') return;
    vid.muted = viewerMuted;
    if (viewerPaused || viewersListOpen) {
      vid.pause();
    } else {
      void vid.play().catch(() => undefined);
    }
  }, [viewerPaused, viewerMuted, viewersListOpen, currentViewedStory]);

  // Reset audio error & guarantee immediate audio stop when switching/closing stories
  useEffect(() => {
    setStoryAudioError(null);
    return () => {
      const aud = storyAudioRef.current;
      if (aud) {
        aud.pause();
        try {
          aud.currentTime = 0;
        } catch {
          // Ignore seek reset errors during teardown
        }
      }
    };
  }, [currentViewedStory?.id]);

  // Sync story attached audio playback within [audioStartSec, audioEndSec]
  useEffect(() => {
    const aud = storyAudioRef.current;
    if (!aud || !currentViewedStory?.audioUrl) return;

    aud.muted = viewerMuted;
    const clipStart = Math.max(0, Number(currentViewedStory.audioStartSec) || 0);
    const hasExplicitEnd =
      typeof currentViewedStory.audioEndSec === 'number' &&
      Number.isFinite(currentViewedStory.audioEndSec) &&
      currentViewedStory.audioEndSec > clipStart;
    const resolveClipEnd = () => {
      const mediaDur = Number.isFinite(aud.duration) && aud.duration > 0 ? aud.duration : clipStart + 30;
      return hasExplicitEnd ? Math.min(currentViewedStory.audioEndSec!, mediaDur) : mediaDur;
    };

    if (viewerPaused || viewersListOpen || confirmDeleteStoryId) {
      aud.pause();
      return;
    }

    if (storyAudioError) {
      aud.pause();
      return;
    }

    const startPlayback = () => {
      const clipEnd = resolveClipEnd();
      if (aud.readyState >= 1 && (aud.currentTime < clipStart || aud.currentTime >= clipEnd - 0.05)) {
        try {
          aud.currentTime = Math.min(clipStart, Math.max(0, (aud.duration || clipStart) - 0.2));
        } catch {
          // Ignore seek errors before metadata completes
        }
      }
      void aud.play().catch(() => {
        // Fallback if unmuted autoplay is blocked before user gesture
        if (!aud.muted) {
          aud.muted = true;
          void aud.play().catch(() => undefined);
        }
      });
    };

    startPlayback();

    const boundaryGuard = window.setInterval(() => {
      if (aud.paused || aud.readyState < 1) return;
      const clipEnd = resolveClipEnd();
      if (aud.currentTime >= clipEnd - 0.06) {
        try {
          aud.currentTime = clipStart;
        } catch {
          // Ignore seek errors
        }
      }
    }, 100);

    return () => {
      window.clearInterval(boundaryGuard);
    };
  }, [
    currentViewedStory?.id,
    currentViewedStory?.audioUrl,
    currentViewedStory?.audioStartSec,
    currentViewedStory?.audioEndSec,
    viewerPaused,
    viewerMuted,
    viewersListOpen,
    confirmDeleteStoryId,
    storyAudioError,
  ]);

  // Deep-link to post or comments when tapped from Notifications
  useEffect(() => {
    if (!focusPostAction?.postId) return;
    const matched = effectivePosts.find((p) => p.id === focusPostAction.postId);
    if (!matched) return;
    if (matched.kind === 'reel' || matched.mediaType === 'video') {
      setFeedSubTab('videos');
    } else {
      setFeedSubTab('feed');
      setFeedFilter('all');
    }
    if (focusPostAction.openComments) {
      setCommentsPost(matched);
    }
  }, [focusPostAction?.nonce, focusPostAction?.postId, focusPostAction?.openComments, effectivePosts, setFeedSubTab]);

  const matchedContactIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of matchedContactsList) {
      if (p?.id) set.add(p.id);
    }
    if (savedContactIds) {
      for (const id of savedContactIds) {
        if (id) set.add(id);
      }
    }
    return set;
  }, [matchedContactsList, savedContactIds]);

  const canViewPost = useCallback(
    (post: GgFeedPost): boolean => {
      if (blockedIds?.has(post.authorId)) return false;
      const priv: GgFeedPostPrivacy = post.privacy || 'contacts';
      if (priv === 'only_me') return post.authorId === myId;
      if (priv === 'public') return true;
      if (priv === 'friends') {
        return post.authorId === myId || effectiveFriendIdSet.has(post.authorId);
      }
      return (
        post.authorId === myId ||
        Boolean(post.isDemo) ||
        effectiveFriendIdSet.has(post.authorId) ||
        matchedContactIdSet.has(post.authorId)
      );
    },
    [blockedIds, myId, effectiveFriendIdSet, matchedContactIdSet]
  );

  // Filtered Feed Posts (search + privacy + blocked + dismissed + All/Reels/Photos)
  const filteredPosts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return effectivePosts.filter((post) => {
      if (dismissedPostIds.has(post.id)) return false;
      if (!canViewPost(post)) return false;
      if (feedFilter === 'reels' && post.kind !== 'reel') return false;
      if (feedFilter === 'photos' && post.kind !== 'photo') return false;
      if (!q) return true;
      const meta = resolveAuthorMeta(post.authorId, post.authorName, post.authorAvatar);
      return (
        meta.name.toLowerCase().includes(q) ||
        post.text.toLowerCase().includes(q)
      );
    });
  }, [effectivePosts, feedFilter, searchText, resolveAuthorMeta, canViewPost, dismissedPostIds]);

  // Video / Reels Posts for dedicated Top Bar "Videos" tab
  const filteredVideoPosts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return effectivePosts.filter((post) => {
      if (!canViewPost(post)) return false;
      if (post.kind !== 'reel' && post.mediaType !== 'video') return false;
      if (!q) return true;
      const meta = resolveAuthorMeta(post.authorId, post.authorName, post.authorAvatar);
      return (
        meta.name.toLowerCase().includes(q) ||
        post.text.toLowerCase().includes(q)
      );
    });
  }, [effectivePosts, searchText, resolveAuthorMeta, canViewPost]);

  // Friends & Friend Request categorization
  const {
    incomingFriendRequests,
    outgoingFriendRequests,
    acceptedFriendItems,
    discoverableContacts,
    suggestedPeopleList,
    connectionByPeerId,
  } = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const byPeer = new Map<string, GgConnectionRecord>();
    const incoming: Array<{ conn: GgConnectionRecord; peer: CustomerChatPeer }> = [];
    const outgoing: Array<{ conn: GgConnectionRecord; peer: CustomerChatPeer }> = [];
    const accepted: Array<{ conn: GgConnectionRecord; peer: CustomerChatPeer }> = [];

    const buildPeerFromConn = (conn: GgConnectionRecord): CustomerChatPeer => {
      const isReq = conn.requesterId === myId;
      const peerId = isReq ? conn.receiverId : conn.requesterId;
      const known = peersById.get(peerId);
      if (known) return known;
      return {
        id: peerId,
        name: (isReq ? conn.receiverName : conn.requesterName) || 'Customer',
        profilePhotoDataUrl: isReq ? conn.receiverAvatar : conn.requesterAvatar,
      };
    };

    const matchesQuery = (peer: CustomerChatPeer): boolean => {
      if (!q) return true;
      const qDigits = q.replace(/\D/g, '');
      const qCore = extractCoreSubscriberDigits(q);
      const handleFormatted = formatGgHandle(
        peer.ggHandle,
        peer.name,
        peer.id
      ).toLowerCase();
      const qHandleBase = q.replace(/^@+/, '').replace(/\.(gg|top)$/, '');
      const phoneMatch =
        (qDigits.length >= 3 || qCore.length >= 3) &&
        (Boolean(qDigits.length >= 4 && peer.phoneTail?.includes(qDigits.slice(-4))) ||
          Boolean(qDigits && peer.fullPhone?.replace(/\D/g, '').includes(qDigits)) ||
          Boolean(
            qCore &&
              (extractCoreSubscriberDigits(peer.fullPhone || '') === qCore ||
                extractCoreSubscriberDigits(peer.normalizedPhone || '') === qCore)
          ) ||
          (peer.phoneDigitsList || []).some((d) => {
            const coreD = extractCoreSubscriberDigits(d);
            return (
              (qDigits.length >= 3 && d.includes(qDigits)) ||
              (qCore.length >= 3 && (coreD === qCore || coreD.includes(qCore)))
            );
          }));
      return (
        peer.name.toLowerCase().includes(q) ||
        Boolean(peer.savedContactName?.toLowerCase().includes(q)) ||
        Boolean(peer.ggHandle?.toLowerCase().includes(q)) ||
        handleFormatted.includes(q) ||
        (qHandleBase.length >= 2 && handleFormatted.includes(qHandleBase)) ||
        Boolean(peer.city?.toLowerCase().includes(q)) ||
        Boolean(peer.state?.toLowerCase().includes(q)) ||
        peer.id.toLowerCase().includes(q) ||
        phoneMatch
      );
    };

    for (const conn of connections) {
      const otherId = conn.requesterId === myId ? conn.receiverId : conn.requesterId;
      if (!otherId || otherId === myId || blockedIds?.has(otherId)) continue;
      if (conn.status === 'pending' || conn.status === 'accepted') {
        const existing = byPeer.get(otherId);
        if (!existing || conn.status === 'accepted') {
          byPeer.set(otherId, conn);
        }
      }
      const peer = buildPeerFromConn(conn);
      if (!matchesQuery(peer)) continue;
      if (conn.status === 'pending') {
        if (conn.receiverId === myId) {
          incoming.push({ conn, peer });
        } else if (conn.requesterId === myId) {
          outgoing.push({ conn, peer });
        }
      } else if (conn.status === 'accepted') {
        accepted.push({ conn, peer });
      }
    }

    accepted.sort((a, b) =>
      (a.peer.savedContactName || a.peer.name).localeCompare(
        b.peer.savedContactName || b.peer.name
      )
    );

    const discoverable = matchedContactsList.filter((peer) => {
      if (!peer.id || peer.id === myId || blockedIds?.has(peer.id)) return false;
      const conn = byPeer.get(peer.id);
      if (conn && (conn.status === 'accepted' || conn.status === 'pending')) {
        return false;
      }
      return matchesQuery(peer);
    });

    const discoverableIds = new Set(discoverable.map((p) => p.id));
    const suggestedList = suggestedPeers
      .filter((peer) => {
        if (!peer.id || peer.id === myId || blockedIds?.has(peer.id)) return false;
        if (discoverableIds.has(peer.id)) return false;
        const conn = byPeer.get(peer.id);
        if (conn && (conn.status === 'accepted' || conn.status === 'pending')) {
          return false;
        }
        return matchesQuery(peer);
      })
      .slice(0, 24);

    return {
      incomingFriendRequests: incoming,
      outgoingFriendRequests: outgoing,
      acceptedFriendItems: accepted,
      discoverableContacts: discoverable,
      suggestedPeopleList: suggestedList,
      connectionByPeerId: byPeer,
    };
  }, [connections, myId, peersById, matchedContactsList, suggestedPeers, searchText, blockedIds]);

  const searchMatchingPeers = useMemo(() => {
    if (!searchText.trim()) return [];
    const seen = new Set<string>();
    const list: CustomerChatPeer[] = [];
    const pushPeer = (peer: CustomerChatPeer | null | undefined) => {
      if (!peer?.id || peer.id === myId || blockedIds?.has(peer.id) || seen.has(peer.id)) {
        return;
      }
      seen.add(peer.id);
      list.push(peer);
    };
    pushPeer(exactPhoneMatchPeer);
    for (const item of acceptedFriendItems) pushPeer(item.peer);
    for (const peer of discoverableContacts) pushPeer(peer);
    for (const item of incomingFriendRequests) pushPeer(item.peer);
    for (const item of outgoingFriendRequests) pushPeer(item.peer);
    for (const peer of suggestedPeopleList) pushPeer(peer);
    for (const peer of remoteSearchPeers) pushPeer(peer);
    return list;
  }, [
    searchText,
    myId,
    blockedIds,
    exactPhoneMatchPeer,
    acceptedFriendItems,
    incomingFriendRequests,
    discoverableContacts,
    outgoingFriendRequests,
    suggestedPeopleList,
    remoteSearchPeers,
  ]);

  const incomingRequestCount = useMemo(
    () =>
      connections.filter(
        (c) =>
          c.receiverId === myId &&
          c.status === 'pending' &&
          !blockedIds?.has(c.requesterId)
      ).length,
    [connections, myId, blockedIds]
  );

  // Merge Firestore notifications + pending friend requests fallback (excluding blocked)
  const mergedNotifications = useMemo(() => {
    const visibleNotifs = notifications.filter((n) => !blockedIds?.has(n.actorId));
    const existingFriendReqActorIds = new Set(
      visibleNotifs
        .filter((n) => n.type === 'friend_request' && !n.read)
        .map((n) => n.actorId)
    );
    const pendingExtras: GgNotification[] = [];
    for (const conn of connections) {
      if (
        conn.receiverId === myId &&
        conn.status === 'pending' &&
        !blockedIds?.has(conn.requesterId)
      ) {
        if (existingFriendReqActorIds.has(conn.requesterId)) continue;
        if (visibleNotifs.some((n) => n.connectionId === conn.id)) continue;
        pendingExtras.push({
          id: `pending-req-${conn.id}`,
          recipientId: myId,
          actorId: conn.requesterId,
          actorName: conn.requesterName || 'Customer',
          actorAvatar: conn.requesterAvatar,
          type: 'friend_request',
          connectionId: conn.id,
          previewText: `${conn.requesterName || 'Someone'} sent you a friend request`,
          read: false,
          createdAt: conn.updatedAt || conn.createdAt,
        });
      }
    }
    return [...pendingExtras, ...visibleNotifs].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [notifications, connections, myId, blockedIds]);

  const unreadNotificationsCount = useMemo(
    () => mergedNotifications.filter((n) => !n.read).length,
    [mergedNotifications]
  );

  // Subscribe to comments when Comments Drawer is open
  useEffect(() => {
    if (!commentsPost) {
      setCommentsList([]);
      setReplyToComment(null);
      setConfirmDeleteCommentId(null);
      return undefined;
    }
    const isDemo =
      Boolean(commentsPost.isDemo) ||
      commentsPost.id.startsWith('demo-') ||
      isDemoEntityId(commentsPost.authorId);
    if (isDemo) {
      const seeded = getDemoPostSampleComments(commentsPost);
      const userAdded = demoPostCommentsMap[commentsPost.id] || [];
      const seenIds = new Set(seeded.map((c) => c.id));
      const combined = [
        ...seeded,
        ...userAdded.filter((c) => !seenIds.has(c.id)),
      ];
      setCommentsList(combined);
      setCommentsLoading(false);
      return undefined;
    }
    setCommentsLoading(true);
    const unsub = api.subscribeGgFeedComments(
      commentsPost.id,
      (list) => {
        setCommentsList(list);
        setCommentsLoading(false);
      },
      () => {
        setCommentsLoading(false);
      }
    );
    return () => unsub();
  }, [commentsPost, demoPostCommentsMap]);

  // Hydrate public-safe reactor profiles for the Liked-By modal
  useEffect(() => {
    if (!likesModalPost) return;
    const reactorIds = Array.from(
      new Set([
        ...Object.keys(likesModalPost.reactionsByUser || {}),
        ...(likesModalPost.likedByIds || []),
      ])
    ).filter(
      (id) =>
        id &&
        id !== myId &&
        !blockedIds?.has(id) &&
        !peersById.has(id) &&
        !hydratedReactorPeers[id]
    );
    if (reactorIds.length === 0) return;
    let cancelled = false;
    void api
      .fetchGgPeersPublicByIds(reactorIds)
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        setHydratedReactorPeers((prev) => {
          const next = { ...prev };
          for (const row of rows) {
            next[row.id] = toPublicSafePeer(row);
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [likesModalPost, myId, blockedIds, peersById, hydratedReactorPeers]);

  // --- Story Handlers ---
  const stopStoryPreviewAudio = useCallback(() => {
    const aud = storyPreviewAudioRef.current;
    if (aud) {
      aud.pause();
      try {
        aud.currentTime = storyAudioStartSec;
      } catch {
        // Ignore seek reset errors
      }
    }
    setStoryAudioPreviewPlaying(false);
    setStoryAudioPreviewTimeSec(storyAudioStartSec);
  }, [storyAudioStartSec]);

  const clearStoryAudio = useCallback(() => {
    const aud = storyPreviewAudioRef.current;
    if (aud) {
      aud.pause();
      try {
        aud.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    if (storyAudioPreviewUrl) URL.revokeObjectURL(storyAudioPreviewUrl);
    setStoryAudioPreviewUrl('');
    setStoryAudioFile(null);
    setStoryAudioTitle('');
    setStoryAudioDurationSec(0);
    setStoryAudioStartSec(0);
    setStoryAudioEndSec(0);
    setStoryAudioPreviewPlaying(false);
    setStoryAudioPreviewTimeSec(0);
    setStoryAudioLoading(false);
  }, [storyAudioPreviewUrl]);

  const resetStoryComposer = () => {
    clearStoryAudio();
    if (storyDraftPreviewUrl) URL.revokeObjectURL(storyDraftPreviewUrl);
    setStoryDraftPreviewUrl('');
    setStoryDraftFile(null);
    setStoryCaption('');
    setStoryBusyStage('');
    setStoryBusyPct(0);
    setStoryError('');
  };

  const handlePickStoryFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStoryError('');
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);
    if (storyDraftPreviewUrl) URL.revokeObjectURL(storyDraftPreviewUrl);
    setStoryDraftType(isVideo ? 'video' : 'image');
    setStoryDraftFile(file);
    setStoryDraftPreviewUrl(URL.createObjectURL(file));
    setStoryComposerOpen(true);
  };

  const handlePickStoryAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStoryError('');
    setStoryAudioLoading(true);
    try {
      const meta = await readAudioFileMetadata(file);
      const minClip = Math.min(MIN_STORY_AUDIO_CLIP_SEC, meta.durationSec);
      const defaultEnd =
        Math.round(
          Math.min(
            meta.durationSec,
            MAX_STORY_AUDIO_CLIP_SEC,
            Math.max(minClip, DEFAULT_STORY_AUDIO_CLIP_SEC)
          ) * 10
        ) / 10;

      if (storyAudioPreviewUrl) URL.revokeObjectURL(storyAudioPreviewUrl);
      const nextUrl = URL.createObjectURL(file);
      setStoryAudioFile(file);
      setStoryAudioPreviewUrl(nextUrl);
      setStoryAudioTitle(meta.title);
      setStoryAudioDurationSec(meta.durationSec);
      setStoryAudioStartSec(0);
      setStoryAudioEndSec(defaultEnd);
      setStoryAudioPreviewTimeSec(0);
      setStoryAudioPreviewPlaying(false);
    } catch (err) {
      setStoryError(
        formatApiError(err, 'Could not read the selected audio track.')
      );
    } finally {
      setStoryAudioLoading(false);
    }
  };

  const handleStoryAudioStartChange = (nextStartRaw: number) => {
    const minClip = Math.min(MIN_STORY_AUDIO_CLIP_SEC, storyAudioDurationSec);
    const maxStart = Math.max(0, storyAudioDurationSec - minClip);
    const nextStart = Math.max(0, Math.min(maxStart, Math.round(nextStartRaw * 10) / 10));
    const prevClipLen = Math.max(
      minClip,
      Math.min(MAX_STORY_AUDIO_CLIP_SEC, storyAudioEndSec - storyAudioStartSec)
    );
    const nextEnd =
      Math.round(Math.min(storyAudioDurationSec, nextStart + prevClipLen) * 10) / 10;

    setStoryAudioStartSec(nextStart);
    setStoryAudioEndSec(Math.max(nextStart + minClip, nextEnd));
    setStoryAudioPreviewTimeSec(nextStart);
    const aud = storyPreviewAudioRef.current;
    if (aud && aud.readyState >= 1) {
      try {
        aud.currentTime = nextStart;
      } catch {
        // Ignore seek errors
      }
    }
  };

  const handleStoryAudioEndChange = (nextEndRaw: number) => {
    const minClip = Math.min(MIN_STORY_AUDIO_CLIP_SEC, storyAudioDurationSec);
    const minEnd = Math.min(storyAudioDurationSec, storyAudioStartSec + minClip);
    const maxEnd = Math.min(
      storyAudioDurationSec,
      storyAudioStartSec + MAX_STORY_AUDIO_CLIP_SEC
    );
    const nextEnd = Math.max(minEnd, Math.min(maxEnd, Math.round(nextEndRaw * 10) / 10));
    setStoryAudioEndSec(nextEnd);
    const aud = storyPreviewAudioRef.current;
    if (aud && aud.currentTime >= nextEnd) {
      try {
        aud.currentTime = storyAudioStartSec;
      } catch {
        // Ignore
      }
    }
  };

  const handleTimelineJump = (e: React.MouseEvent<HTMLDivElement>) => {
    if (storyAudioDurationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    handleStoryAudioStartChange(ratio * storyAudioDurationSec);
  };

  const handleToggleStoryAudioPreview = () => {
    const aud = storyPreviewAudioRef.current;
    if (!aud || !storyAudioPreviewUrl) return;
    if (!aud.paused) {
      aud.pause();
      setStoryAudioPreviewPlaying(false);
      return;
    }
    if (aud.currentTime < storyAudioStartSec || aud.currentTime >= storyAudioEndSec - 0.05) {
      try {
        aud.currentTime = storyAudioStartSec;
      } catch {
        // Ignore
      }
    }
    void aud
      .play()
      .then(() => setStoryAudioPreviewPlaying(true))
      .catch(() => setStoryAudioPreviewPlaying(false));
  };

  const handlePublishStory = async () => {
    if (!storyDraftFile || storyBusyStage) return;
    setStoryError('');
    stopStoryPreviewAudio();
    try {
      let uploadFile = storyDraftFile;
      let durationSec: number | undefined;

      if (storyDraftType === 'image') {
        setStoryBusyStage('Compressing photo (~80–100KB)...');
        setStoryBusyPct(18);
        const compressedDataUrl = await resizeImageFileToDataUrl(storyDraftFile, 1200, {
          quality: 0.86,
        });
        uploadFile = dataUrlToFile(compressedDataUrl, `gg-story-${Date.now()}.jpg`);
      } else {
        setStoryBusyStage('Compressing short video...');
        setStoryBusyPct(10);
        const compressed = await compressVideoFile(storyDraftFile, {
          maxDimension: 960,
          targetMaxBytes: 4 * 1024 * 1024,
          maxDurationSec: 30,
          videoBitsPerSecond: 850_000,
          onProgress: (pct) => setStoryBusyPct(Math.round(pct * 0.45)),
        });
        uploadFile = compressed.file;
        durationSec = compressed.durationSec;
      }

      setStoryBusyStage('Uploading story media...');
      const hasAudio = Boolean(storyAudioFile);
      const record = await uploadMediaToCloudinary(uploadFile, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/gg-stories',
        relatedEntityType: 'gg_story',
        uploadedByUid: myId,
        allowedTypes: [storyDraftType],
        onProgress: (pct) => {
          const scaled = hasAudio ? Math.round(pct * 0.55) : pct;
          setStoryBusyPct(storyDraftType === 'video' ? 45 + Math.round(pct * 0.35) : scaled);
        },
      });

      let audioUrl: string | undefined;
      let audioPublicId: string | undefined;
      let audioTitle: string | undefined;
      let audioStartSec: number | undefined;
      let audioEndSec: number | undefined;
      let audioDurationSec: number | undefined;

      if (storyAudioFile) {
        let audioUploadFile = storyAudioFile;
        let finalStart = storyAudioStartSec;
        let finalEnd = storyAudioEndSec;
        let finalTrackDur = storyAudioDurationSec;

        if (storyAudioFile.size > MAX_DIRECT_AUDIO_UPLOAD_BYTES) {
          setStoryBusyStage('Trimming large audio segment...');
          setStoryBusyPct(62);
          const trimmed = await trimAudioSegmentToWavFile(
            storyAudioFile,
            storyAudioStartSec,
            storyAudioEndSec
          );
          audioUploadFile = trimmed.file;
          finalStart = 0;
          finalEnd = trimmed.durationSec;
          finalTrackDur = trimmed.durationSec;
        }

        setStoryBusyStage('Uploading music clip...');
        const audioRecord = await uploadAudioToCloudinary(audioUploadFile, {
          role: 'customer',
          appSource: 'glamour-galleria',
          folder: 'glamour-galleria/gg-story-audio',
          relatedEntityType: 'gg_story',
          uploadedByUid: myId,
          onProgress: (pct) => setStoryBusyPct(65 + Math.round(pct * 0.3)),
        });
        audioUrl = audioRecord.secureUrl;
        audioPublicId = audioRecord.publicId;
        audioTitle = storyAudioTitle.trim() || 'Music Clip';
        audioStartSec = finalStart;
        audioEndSec = finalEnd;
        audioDurationSec = finalTrackDur || audioRecord.duration;

        if (storyDraftType === 'image' && audioEndSec > audioStartSec) {
          durationSec = Math.min(30, Math.max(5.5, audioEndSec - audioStartSec));
        }
      }

      setStoryBusyStage('Publishing 24h story...');
      setStoryBusyPct(98);
      await api.createGgStory({
        author: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        mediaType: storyDraftType,
        mediaUrl: record.secureUrl,
        cloudinaryPublicId: record.publicId,
        caption: storyCaption.trim() || undefined,
        durationSec: durationSec ?? record.duration,
        audioUrl,
        audioPublicId,
        audioTitle,
        audioStartSec,
        audioEndSec,
        audioDurationSec,
      });

      resetStoryComposer();
      setStoryComposerOpen(false);
      onToast('Your 24-hour story is live for contacts.');
    } catch (err) {
      setStoryError(formatApiError(err, 'Could not publish story. Please try again.'));
    } finally {
      setStoryBusyStage('');
      setStoryBusyPct(0);
    }
  };

  const handleSendStoryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentViewedStory || viewerReplySending) return;
    const clean = viewerReplyText.trim();
    if (!clean) return;
    if (
      currentViewedStory.isDemo ||
      currentViewedStory.id.startsWith('demo-') ||
      isDemoEntityId(currentViewedStory.authorId)
    ) {
      setViewerReplyText('');
      onToast('You can message them once your friend request is accepted.');
      return;
    }
    const peer = peersById.get(currentViewedStory.authorId);
    if (!peer) {
      onToast('Open contacts to chat with this user.');
      return;
    }
    setViewerReplySending(true);
    try {
      const thread = await api.getOrCreateGgChatThread(
        {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        peer
      );
      await api.sendGgChatMessage({
        threadId: thread.id,
        sender: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        receiver: peer,
        type: 'text',
        text: `Replied to your story: ${clean}`,
      });
      setViewerReplyText('');
      onToast(`Reply sent to ${peer.savedContactName || peer.name}`);
    } catch (err) {
      onToast(formatApiError(err, 'Could not send story reply.'));
    } finally {
      setViewerReplySending(false);
    }
  };

  const handleDeleteViewedStory = async (storyId: string) => {
    try {
      await api.deleteGgStory(storyId, myId);
      setConfirmDeleteStoryId(null);
      onToast('Story deleted.');
      if (currentViewerGroup && currentViewerGroup.stories.length <= 1) {
        setViewerAuthorId(null);
      } else if (
        currentViewerGroup &&
        viewerIndex >= currentViewerGroup.stories.length - 1
      ) {
        setViewerIndex((i) => Math.max(0, i - 1));
      }
    } catch (err) {
      onToast(formatApiError(err, 'Could not delete story.'));
    }
  };

  // --- Post / Reels Composer Handlers ---
  const resetPostComposer = () => {
    if (postDraftPreviewUrl) URL.revokeObjectURL(postDraftPreviewUrl);
    setPostDraftPreviewUrl('');
    setPostDraftFile(null);
    setPostDraftText('');
    setPostDraftKind('text');
    setPostDraftPrivacy('friends');
    setPostMediaStats(null);
    setPostBusyStage('');
    setPostBusyPct(0);
    setPostError('');
  };

  const openPostComposerWithMode = (mode: GgFeedPostKind, triggerPicker = false) => {
    resetPostComposer();
    setPostDraftKind(mode);
    setPostComposerOpen(true);
    if (triggerPicker) {
      window.setTimeout(() => {
        if (mode === 'photo') postPhotoInputRef.current?.click();
        if (mode === 'reel') postReelInputRef.current?.click();
      }, 120);
    }
  };

  const handlePickPostPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostError('');
    setPostBusyStage('Compressing photo (~80–100KB)...');
    setPostBusyPct(35);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 1200, {
        quality: 0.86,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-post-${Date.now()}.jpg`
      );
      if (postDraftPreviewUrl) URL.revokeObjectURL(postDraftPreviewUrl);
      setPostDraftKind('photo');
      setPostDraftFile(compressedFile);
      setPostDraftPreviewUrl(URL.createObjectURL(compressedFile));
      setPostMediaStats({
        originalBytes: file.size,
        compressedBytes: compressedFile.size,
      });
    } catch (err) {
      setPostError(formatApiError(err, 'Could not compress selected photo.'));
    } finally {
      setPostBusyStage('');
      setPostBusyPct(0);
    }
  };

  const handlePickPostReel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostError('');
    setPostBusyStage('Compressing Reels video...');
    setPostBusyPct(8);
    try {
      const compressed = await compressVideoFile(file, {
        maxDimension: 1280,
        targetMaxBytes: 6.5 * 1024 * 1024,
        maxDurationSec: 60,
        videoBitsPerSecond: 1_050_000,
        onProgress: (pct) => setPostBusyPct(pct),
      });
      if (postDraftPreviewUrl) URL.revokeObjectURL(postDraftPreviewUrl);
      setPostDraftKind('reel');
      setPostDraftFile(compressed.file);
      setPostDraftPreviewUrl(URL.createObjectURL(compressed.file));
      setPostMediaStats({
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        width: compressed.width,
        height: compressed.height,
        durationSec: compressed.durationSec,
      });
    } catch (err) {
      setPostError(formatApiError(err, 'Could not prepare Reels video.'));
    } finally {
      setPostBusyStage('');
      setPostBusyPct(0);
    }
  };

  const handlePublishPost = async () => {
    if (postBusyStage) return;
    setPostError('');

    if (postDraftKind === 'text' && !postDraftText.trim()) {
      setPostError("Write something on your mind before posting.");
      return;
    }
    if ((postDraftKind === 'photo' || postDraftKind === 'reel') && !postDraftFile) {
      setPostError(
        postDraftKind === 'reel'
          ? 'Please select a vertical video for your Reel.'
          : 'Please select a photo to upload.'
      );
      return;
    }

    try {
      let mediaUrl: string | undefined;
      let mediaType: 'image' | 'video' | undefined;
      let cloudinaryPublicId: string | undefined;

      if (postDraftFile && (postDraftKind === 'photo' || postDraftKind === 'reel')) {
        const expectedType = postDraftKind === 'reel' ? 'video' : 'image';
        setPostBusyStage(
          expectedType === 'video' ? 'Uploading Reel video...' : 'Uploading compressed photo...'
        );
        setPostBusyPct(10);
        const record = await uploadMediaToCloudinary(postDraftFile, {
          role: 'customer',
          appSource: 'glamour-galleria',
          folder:
            postDraftKind === 'reel'
              ? 'glamour-galleria/gg-reels'
              : 'glamour-galleria/gg-feed',
          relatedEntityType: 'gg_feed',
          uploadedByUid: myId,
          allowedTypes: [expectedType],
          onProgress: (pct) => setPostBusyPct(pct),
        });
        mediaUrl = record.secureUrl;
        mediaType = record.resourceType;
        cloudinaryPublicId = record.publicId;
      }

      setPostBusyStage('Publishing to Feed...');
      await api.createGgFeedPost({
        author: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        kind: postDraftKind,
        privacy: postDraftPrivacy,
        text: postDraftText.trim(),
        mediaUrl,
        mediaType,
        cloudinaryPublicId,
        mediaWidth: postMediaStats?.width,
        mediaHeight: postMediaStats?.height,
        mediaBytes: postMediaStats?.compressedBytes,
        mediaDurationSec: postMediaStats?.durationSec,
      });

      resetPostComposer();
      setPostComposerOpen(false);
      onToast(
        postDraftKind === 'reel'
          ? 'Reel published to your feed.'
          : 'Post published to your feed.'
      );
    } catch (err) {
      setPostError(formatApiError(err, 'Could not publish post right now.'));
    } finally {
      setPostBusyStage('');
      setPostBusyPct(0);
    }
  };

  const handleSaveEditedPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost || savingEditPost) return;
    if (editingPost.kind === 'text' && !editPostText.trim()) {
      onToast('Text posts cannot be empty.');
      return;
    }
    setSavingEditPost(true);
    try {
      await api.updateGgFeedPost(editingPost.id, myId, {
        text: editPostText,
        privacy: editPostPrivacy,
      });
      setEditingPost(null);
      onToast('Post updated.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not update post.'));
    } finally {
      setSavingEditPost(false);
    }
  };

  // --- Post Interaction Handlers ---
  const handleSelectReaction = async (
    post: GgFeedPost,
    reaction: GgReactionType | null
  ) => {
    if (likingPostIds[post.id]) return;
    setReactionTrayPostId(null);
    if (
      post.isDemo ||
      post.id.startsWith('demo-') ||
      isDemoEntityId(post.authorId)
    ) {
      setDemoPostReactionOverrides((prev) => ({ ...prev, [post.id]: reaction }));
      return;
    }
    setLikingPostIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      await api.setGgFeedPostReaction(
        post.id,
        myId,
        reaction,
        {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        }
      );
    } catch (err) {
      onToast(formatApiError(err, 'Could not update reaction.'));
    } finally {
      setLikingPostIds((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentsPost || commentSending) return;
    const clean = commentInput.trim();
    if (!clean) return;
    if (
      commentsPost.isDemo ||
      commentsPost.id.startsWith('demo-') ||
      isDemoEntityId(commentsPost.authorId)
    ) {
      const localCmt: GgFeedComment = {
        id: `demo-cmt-${Date.now()}`,
        postId: commentsPost.id,
        authorId: loggedInCustomer.id,
        authorName: loggedInCustomer.name,
        authorAvatar: loggedInCustomer.profilePhotoDataUrl,
        kycVerified: isMyKycVerified,
        parentCommentId: replyToComment?.id,
        replyToAuthorName: replyToComment?.authorName,
        text: clean,
        createdAt: new Date().toISOString(),
      };
      setDemoPostCommentsMap((prev) => ({
        ...prev,
        [commentsPost.id]: [...(prev[commentsPost.id] || []), localCmt],
      }));
      setCommentInput('');
      setReplyToComment(null);
      return;
    }
    setCommentSending(true);
    try {
      await api.addGgFeedComment(
        commentsPost.id,
        {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
          kycVerified: isMyKycVerified,
        },
        clean,
        replyToComment
          ? {
              parentCommentId: replyToComment.id,
              replyToAuthorName: replyToComment.authorName,
            }
          : undefined
      );
      setCommentInput('');
      setReplyToComment(null);
    } catch (err) {
      onToast(formatApiError(err, 'Could not post comment.'));
    } finally {
      setCommentSending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!commentsPost || deletingCommentId) return;
    if (
      commentsPost.isDemo ||
      commentsPost.id.startsWith('demo-') ||
      isDemoEntityId(commentsPost.authorId)
    ) {
      setDemoPostCommentsMap((prev) => ({
        ...prev,
        [commentsPost.id]: (prev[commentsPost.id] || []).filter(
          (c) => c.id !== commentId
        ),
      }));
      setConfirmDeleteCommentId(null);
      onToast('Comment deleted.');
      return;
    }
    setDeletingCommentId(commentId);
    try {
      await api.deleteGgFeedComment(commentsPost.id, commentId, myId);
      setConfirmDeleteCommentId(null);
      onToast('Comment deleted.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not delete comment.'));
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleSharePostToPeer = async (peer: CustomerChatPeer) => {
    if (!sharePost || sharingToPeerId) return;
    setSharingToPeerId(peer.id);
    try {
      const thread = await api.getOrCreateGgChatThread(
        {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        peer
      );
      const authorMeta = resolveAuthorMeta(
        sharePost.authorId,
        sharePost.authorName,
        sharePost.authorAvatar
      );
      const caption = sharePost.text
        ? `${authorMeta.name} posted: ${sharePost.text}`
        : `Shared ${sharePost.kind === 'reel' ? 'Reel' : 'Post'} from ${authorMeta.name}`;

      await api.sendGgChatMessage({
        threadId: thread.id,
        sender: {
          id: loggedInCustomer.id,
          name: loggedInCustomer.name,
          profilePhotoDataUrl: loggedInCustomer.profilePhotoDataUrl,
        },
        receiver: peer,
        type:
          sharePost.mediaUrl && sharePost.mediaType
            ? sharePost.mediaType
            : 'text',
        text: caption,
        mediaUrl: sharePost.mediaUrl,
        mediaType: sharePost.mediaType,
        cloudinaryPublicId: sharePost.cloudinaryPublicId,
      });
      await api.incrementGgFeedPostShare(sharePost.id);
      setSharePost(null);
      onToast(`Shared with ${peer.savedContactName || peer.name}.`);
    } catch (err) {
      onToast(formatApiError(err, 'Could not share post in chat.'));
    } finally {
      setSharingToPeerId(null);
    }
  };

  const handleExternalShare = async (post: GgFeedPost) => {
    const authorMeta = resolveAuthorMeta(post.authorId, post.authorName, post.authorAvatar);
    const shareText = `${authorMeta.name} on GG MESSAGE${post.text ? `: ${post.text}` : ''}`;
    const shareUrl = post.mediaUrl || 'https://message.glamourgalleria.top';
    const isDemo =
      Boolean(post.isDemo) ||
      post.id.startsWith('demo-') ||
      isDemoEntityId(post.authorId);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `GG MESSAGE · ${authorMeta.name}`,
          text: shareText,
          url: shareUrl,
        });
        if (!isDemo) {
          await api.incrementGgFeedPostShare(post.id);
        }
        setSharePost(null);
        return;
      } catch (err) {
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name || '')
            : '';
        if (name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      if (!isDemo) {
        await api.incrementGgFeedPostShare(post.id);
      }
      setSharePost(null);
      onToast('Post link copied to clipboard.');
    } catch {
      onToast('Copy or share is unavailable on this browser.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (deletingPostId) return;
    setDeletingPostId(postId);
    try {
      await api.deleteGgFeedPost(postId, myId);
      setConfirmDeletePostId(null);
      onToast('Post deleted.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not delete post.'));
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (markingAllRead) return;
    setMarkingAllRead(true);
    try {
      await api.markAllGgNotificationsRead(myId);
    } catch (err) {
      onToast(formatApiError(err, 'Could not clear notification badges.'));
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleNotificationTap = async (notif: GgNotification) => {
    if (!notif.read && !notif.id.startsWith('pending-req-')) {
      void api.markGgNotificationRead(notif.id);
    }
    if (notif.type === 'friend_request' || notif.type === 'friend_accepted') {
      const peer = toPublicSafePeer(
        peersById.get(notif.actorId) || {
          id: notif.actorId,
          name: notif.actorName,
          profilePhotoDataUrl: notif.actorAvatar,
        }
      );
      if (notif.type === 'friend_request') {
        setFeedSubTab('friends');
      } else {
        onInspectPeerProfile(peer);
      }
      return;
    }
    if (notif.postId) {
      const targetPost = posts.find((p) => p.id === notif.postId);
      if (targetPost) {
        setFeedSubTab(
          targetPost.kind === 'reel' || targetPost.mediaType === 'video'
            ? 'videos'
            : 'feed'
        );
        setCommentsPost(targetPost);
      } else {
        setFeedSubTab('feed');
        onToast('This post is no longer available.');
      }
    }
  };

  const renderFriendStatusButton = (peer: CustomerChatPeer, compact = false) => {
    const conn = connectionByPeerId.get(peer.id);
    const isBusy = busyPeerId === peer.id;

    if (!conn && demoPendingFriendIds?.has(peer.id)) {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] px-2.5 py-1.5 text-[11px] font-semibold text-[#9F2952]">
            <Clock className="w-3 h-3" />
            <span>Requested</span>
          </span>
          <button
            type="button"
            onClick={() => onCancelDemoFriendRequest?.(peer)}
            className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#54656f] hover:bg-[#F3F4F6] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      );
    }

    if (!conn) {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onSendFriendRequest(peer)}
          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EC5A87] text-white font-bold hover:bg-[#D94674] disabled:opacity-50 cursor-pointer shrink-0 ${
            compact ? 'px-2.5 text-[11px]' : 'px-3.5 text-xs'
          }`}
        >
          {isBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <UserPlus className="w-3.5 h-3.5" />
          )}
          <span>Add Friend</span>
        </button>
      );
    }

    if (conn.status === 'pending' && conn.requesterId === myId) {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] px-2.5 py-1.5 text-[11px] font-semibold text-[#9F2952]">
            <Clock className="w-3 h-3" />
            <span>Requested</span>
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onCancelOrRemoveFriend(conn, peer.savedContactName || peer.name)
            }
            className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#54656f] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      );
    }

    if (conn.status === 'pending' && conn.receiverId === myId) {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRespondFriendRequest(conn, 'accepted', peer)}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-3 text-[11px] font-bold text-white hover:bg-[#D94674] disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Accept</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRespondFriendRequest(conn, 'rejected', peer)}
            className="min-h-[38px] rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#54656f] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
          >
            Decline
          </button>
        </div>
      );
    }

    if (conn.status === 'accepted') {
      if (confirmRemoveConnId === conn.id) {
        return (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setConfirmRemoveConnId(null);
                onCancelOrRemoveFriend(conn, peer.savedContactName || peer.name);
              }}
              className="min-h-[36px] rounded-xl bg-rose-600 px-2.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemoveConnId(null)}
              className="min-h-[36px] rounded-xl border border-[#E5E7EB] px-2 text-[11px] font-semibold text-[#54656f] cursor-pointer"
            >
              Keep
            </button>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => setConfirmRemoveConnId(conn.id)}
          className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 text-[11px] font-bold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer shrink-0"
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Friends</span>
        </button>
      );
    }

    return null;
  };

  const renderPostCard = (post: GgFeedPost, keyPrefix = 'feed') => {
    const authorMeta = resolveAuthorMeta(
      post.authorId,
      post.authorName,
      post.authorAvatar
    );
    const isOwn = post.authorId === myId;
    const myReaction = post.reactionsByUser?.[myId];
    const likedByMe =
      Boolean(myReaction) ||
      (Array.isArray(post.likedByIds) ? post.likedByIds.includes(myId) : false);
    const reactionCount = Math.max(
      Number(post.likesCount ?? post.likedByIds?.length) || 0,
      Object.keys(post.reactionsByUser || {}).length
    );
    const commentsCount = Number(post.commentsCount) || 0;
    const sharesCount = Number(post.sharesCount) || 0;
    const postPrivacy: GgFeedPostPrivacy = post.privacy || 'contacts';
    const rawPeerObj = !isOwn
      ? peersById.get(post.authorId) || {
          id: post.authorId,
          name: authorMeta.name,
          profilePhotoDataUrl: authorMeta.avatar,
          kycVerified: authorMeta.kycVerified,
        }
      : undefined;
    const publicInspectPeer = rawPeerObj ? toPublicSafePeer(rawPeerObj) : undefined;
    const activeReactionMeta = myReaction
      ? FEED_REACTION_BY_ID[myReaction]
      : likedByMe
        ? FEED_REACTION_BY_ID.like
        : null;
    const uniqueReactionEmojis = Array.from(
      new Set(
        Object.values(post.reactionsByUser || {}).map(
          (r) => FEED_REACTION_BY_ID[r]?.emoji || '👍'
        )
      )
    ).slice(0, 3);

    const reactorIdsOrdered = Array.from(
      new Set([
        ...Object.keys(post.reactionsByUser || {}),
        ...(post.likedByIds || []),
      ])
    ).filter((id) => !blockedIds?.has(id));
    const firstKnownReactorId =
      reactorIdsOrdered.find((id) => id !== myId && peersById.has(id)) ||
      reactorIdsOrdered[0];
    const firstReactorName = firstKnownReactorId
      ? firstKnownReactorId === myId
        ? 'You'
        : peersById.get(firstKnownReactorId)?.savedContactName ||
          peersById.get(firstKnownReactorId)?.name ||
          hydratedReactorPeers[firstKnownReactorId]?.name ||
          ''
      : '';
    const likeSummaryLabel =
      reactionCount <= 0
        ? ''
        : firstReactorName
          ? reactionCount === 1
            ? `Liked by ${firstReactorName}`
            : `Liked by ${firstReactorName} and ${reactionCount - 1} ${
                reactionCount - 1 === 1 ? 'other' : 'others'
              }`
          : `${reactionCount} ${reactionCount === 1 ? 'like' : 'likes'}`;

    return (
      <article
        key={`${keyPrefix}-post-${post.id}`}
        className="rounded-2xl border border-[#F5DCE6] bg-white overflow-visible shadow-2xs"
      >
        {/* Author Header */}
        <div className="px-3.5 pt-3.5 pb-2 flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (publicInspectPeer) {
                onInspectPeerProfile(publicInspectPeer);
              }
            }}
            className={`flex items-center gap-2.5 min-w-0 text-left ${
              publicInspectPeer ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <CustomerAvatar
              photoDataUrl={authorMeta.avatar}
              name={authorMeta.name}
              size={42}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[14px] font-bold text-[#111b21] truncate">
                  {authorMeta.name}
                </span>
                {authorMeta.kycVerified && <GgVerifiedBlueTick size={14} />}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#667781] flex-wrap">
                <span>{formatRelativeTime(post.createdAt, nowMs)}</span>
                <span aria-hidden="true">·</span>
                <span
                  title={FEED_PRIVACY_LABELS[postPrivacy]}
                  className="inline-flex items-center gap-0.5 text-[#667781]"
                >
                  {postPrivacy === 'only_me' ? (
                    <Lock className="w-3 h-3" />
                  ) : postPrivacy === 'friends' ? (
                    <Users className="w-3 h-3" />
                  ) : postPrivacy === 'contacts' ? (
                    <UserCheck className="w-3 h-3" />
                  ) : (
                    <Globe className="w-3 h-3" />
                  )}
                </span>
                {post.editedAt && (
                  <span className="text-[10px] text-[#94A3B8]">· Edited</span>
                )}
              </div>
            </div>
          </button>

          <div className="relative flex items-center gap-0.5 shrink-0">
            {isOwn && confirmDeletePostId === post.id ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={deletingPostId === post.id}
                  onClick={() => void handleDeletePost(post.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {deletingPostId === post.id ? 'Deleting...' : 'Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePostId(null)}
                  className="px-2 py-1.5 rounded-lg border border-[#E5E7EB] text-[11px] font-semibold text-[#54656f] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPostMenuId((prev) => (prev === post.id ? null : post.id))
                  }
                  aria-label="Post options"
                  className="min-h-[36px] min-w-[36px] rounded-full hover:bg-[#FFF0F5] text-[#54656f] flex items-center justify-center cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isOwn) {
                      setConfirmDeletePostId(post.id);
                    } else {
                      setDismissedPostIds((prev) => {
                        const next = new Set(prev);
                        next.add(post.id);
                        return next;
                      });
                    }
                  }}
                  aria-label={isOwn ? 'Delete post' : 'Hide post'}
                  className="min-h-[36px] min-w-[36px] rounded-full hover:bg-[#FFF0F5] text-[#54656f] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </>
            )}

            {postMenuId === post.id && (
              <div className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-[#F4D0DC] bg-white shadow-lg py-1 text-left">
                {isOwn ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPostMenuId(null);
                        setEditingPost(post);
                        setEditPostText(post.text || '');
                        setEditPostPrivacy(post.privacy || 'contacts');
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#E14D7C]" />
                      <span>Edit post</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPostMenuId(null);
                        setConfirmDeletePostId(post.id);
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete post</span>
                    </button>
                  </>
                ) : (
                  <>
                    {rawPeerObj && (
                      <button
                        type="button"
                        onClick={() => {
                          setPostMenuId(null);
                          onOpenPeerChat(rawPeerObj);
                        }}
                        className="w-full px-3 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-[#E14D7C]" />
                        <span>Message {authorMeta.name}</span>
                      </button>
                    )}
                    {publicInspectPeer && (
                      <button
                        type="button"
                        onClick={() => {
                          setPostMenuId(null);
                          onInspectPeerProfile(publicInspectPeer);
                        }}
                        className="w-full px-3 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#E14D7C]" />
                        <span>View profile</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPostMenuId(null);
                        setDismissedPostIds((prev) => {
                          const next = new Set(prev);
                          next.add(post.id);
                          return next;
                        });
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold text-[#54656f] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hide post</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Caption / Text */}
        {post.text && (
          <p className="px-3.5 pb-2.5 text-sm text-[#111b21] whitespace-pre-wrap break-words leading-relaxed">
            {post.text}
          </p>
        )}

        {/* Media: Photo or Vertical Reel */}
        {post.mediaUrl && post.kind === 'photo' && (
          <button
            type="button"
            onClick={() =>
              onOpenMediaLightbox({
                url: post.mediaUrl!,
                type: 'image',
                caption: post.text || authorMeta.name,
              })
            }
            className="block w-full bg-[#FFF7FA] cursor-pointer"
          >
            <img
              src={getOptimizedMediaUrl(post.mediaUrl, 'image')}
              alt={post.text || `${authorMeta.name} photo`}
              referrerPolicy="no-referrer"
              className="w-full max-h-[480px] object-cover"
            />
          </button>
        )}

        {post.mediaUrl && (post.kind === 'reel' || post.mediaType === 'video') && (
          <div className="px-3 pb-2">
            <FeedReelPlayer
              mediaUrl={post.mediaUrl}
              muted={reelsMuted}
              durationSec={post.mediaDurationSec}
              onToggleMute={() => setReelsMuted((m) => !m)}
            />
          </div>
        )}

        {/* Clickable Counts Summary */}
        {(reactionCount > 0 || commentsCount > 0 || sharesCount > 0) && (
          <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-[12px] text-[#54656f] border-t border-[#FAF0F4]">
            {reactionCount > 0 ? (
              <button
                type="button"
                onClick={() => setLikesModalPost(post)}
                className="inline-flex items-center gap-1.5 hover:underline text-[#111b21] font-medium cursor-pointer min-w-0 truncate"
              >
                <span className="shrink-0">
                  {uniqueReactionEmojis.length > 0 ? uniqueReactionEmojis.join('') : '👍❤️'}
                </span>
                <span className="truncate">{likeSummaryLabel}</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono-num">
              {commentsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCommentsPost(post)}
                  className="hover:underline cursor-pointer"
                >
                  {commentsCount} {commentsCount === 1 ? 'comment' : 'comments'}
                </button>
              )}
              {commentsCount > 0 && sharesCount > 0 && (
                <span aria-hidden="true">·</span>
              )}
              {sharesCount > 0 && (
                <span>
                  {sharesCount} {sharesCount === 1 ? 'share' : 'shares'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Reaction / Comment / Share Action Row */}
        <div className="relative grid grid-cols-3 border-t border-[#F7E4EC] px-1.5 py-1">
          {reactionTrayPostId === post.id && (
            <div className="absolute -top-11 left-2 z-20 rounded-full border border-[#F4D0DC] bg-white px-2 py-1 shadow-lg flex items-center gap-1">
              {FEED_REACTION_CHOICES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void handleSelectReaction(post, r.id)}
                  title={r.label}
                  className="w-8 h-8 rounded-full hover:bg-[#FFF0F5] flex items-center justify-center text-base transition-transform hover:scale-125 cursor-pointer"
                >
                  {r.emoji}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                void handleSelectReaction(post, likedByMe ? null : 'like')
              }
              disabled={Boolean(likingPostIds[post.id])}
              className={`flex-1 min-h-[42px] rounded-xl hover:bg-[#FFF5F8] flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeReactionMeta ? activeReactionMeta.colorClass : 'text-[#54656f]'
              }`}
            >
              {activeReactionMeta ? (
                <span>{activeReactionMeta.emoji}</span>
              ) : (
                <Heart className="w-4 h-4" />
              )}
              <span>{activeReactionMeta ? activeReactionMeta.label : 'Like'}</span>
            </button>
            <button
              type="button"
              aria-label="Choose reaction"
              onClick={() =>
                setReactionTrayPostId((prev) =>
                  prev === post.id ? null : post.id
                )
              }
              className="w-7 h-9 rounded-lg hover:bg-[#FFF0F5] text-[#667781] flex items-center justify-center cursor-pointer"
            >
              <Smile className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCommentsPost(post)}
            className="min-h-[42px] rounded-xl hover:bg-[#FFF5F8] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#54656f] transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Comment</span>
          </button>

          <button
            type="button"
            onClick={() => setSharePost(post)}
            className="min-h-[42px] rounded-xl hover:bg-[#FFF5F8] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#54656f] transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
        </div>
      </article>
    );
  };

  const canPortal = typeof document !== 'undefined';

  return (
    <div className="pb-20 max-w-2xl mx-auto">
      {/* Hidden input for quick Story picking */}
      <input
        ref={storyFileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={handlePickStoryFile}
      />

      {/* PHONE 2 STICKY TOP HEADER: GG MESSAGE (#1877F2) + (+), Search, Chat/Messenger + 6-item Navigation Bar */}
      <div className="sticky top-0 z-20 bg-gradient-to-b from-white via-white to-[#FFF7FA] border-b border-[#F4D8E3]">
        {/* Row 1: Brand + Quick Actions */}
        <div className="relative px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <div className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-[#1877F2]">
            GG MESSAGE
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setQuickAddMenuOpen((v) => !v)}
              aria-label="Create post or story"
              className="w-9 h-9 rounded-full border border-[#F3D2DF] bg-[#FFF8FA] hover:bg-[#FFEBF2] text-[#111b21] flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setFeedSearchOpen((v) => !v)}
              aria-label="Search Feed"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                feedSearchOpen || searchText.trim()
                  ? 'bg-[#FFE5EF] text-[#E14D7C]'
                  : 'hover:bg-[#FFF0F5] text-[#111b21]'
              }`}
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onSwitchToChats?.()}
              aria-label="Open Chats"
              className="relative w-9 h-9 rounded-full hover:bg-[#FFF0F5] text-[#111b21] flex items-center justify-center cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              {totalChatUnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E14D7C] text-white text-[10px] font-mono-num font-bold flex items-center justify-center border-2 border-white">
                  {totalChatUnreadCount > 9 ? '9+' : totalChatUnreadCount}
                </span>
              )}
            </button>
          </div>

          {quickAddMenuOpen && (
            <div className="absolute right-3 top-12 z-30 w-44 rounded-2xl border border-[#F4D0DC] bg-white shadow-xl py-1.5">
              <button
                type="button"
                onClick={() => {
                  setQuickAddMenuOpen(false);
                  openPostComposerWithMode('text', false);
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
              >
                <Newspaper className="w-4 h-4 text-[#EC5A87]" />
                <span>Create Post</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickAddMenuOpen(false);
                  openPostComposerWithMode('photo', true);
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-emerald-600" />
                <span>Share Photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickAddMenuOpen(false);
                  setFeedSubTab('videos');
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
              >
                <Clapperboard className="w-4 h-4 text-[#E14D7C]" />
                <span>Reels (Upcoming)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickAddMenuOpen(false);
                  storyFileInputRef.current?.click();
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#EC5A87]" />
                <span>Create Story</span>
              </button>
            </div>
          )}
        </div>

        {/* Optional Expandable Search Input */}
        {(feedSearchOpen || searchText.trim().length > 0) && (
          <div className="px-3.5 pb-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8E6474] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => onSearchTextChange?.(e.target.value)}
                placeholder="Search name, @handle.gg, or mobile number..."
                className="w-full pl-9 pr-9 py-2 rounded-full border border-[#F2D5E0] bg-[#FFF5F8] text-xs sm:text-sm text-[#111b21] focus:outline-none focus:ring-2 focus:ring-[#EC5A87]/35"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => onSearchTextChange?.('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-[#FCE3EC] text-[#667781] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Row 2: 6-Item Top Navigation Bar (Feed | Video/Reels | Friends | Groups | Notifications | Menu) */}
        <div
          role="tablist"
          aria-label="Feed navigation"
          className="grid grid-cols-6 px-1"
        >
          {(
            [
              { id: 'feed', label: 'Feed', icon: Home, badge: 0 },
              { id: 'videos', label: 'Video/Reels', icon: Clapperboard, badge: 0 },
              {
                id: 'friends',
                label: 'Friends',
                icon: Users,
                badge: incomingRequestCount,
              },
              { id: 'groups', label: 'Groups', icon: Users, badge: 0 },
              {
                id: 'notifications',
                label: 'Notifications',
                icon: Bell,
                badge: unreadNotificationsCount,
              },
              { id: 'menu', label: 'Menu', icon: Menu, badge: 0 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active =
              item.id !== 'groups' &&
              item.id !== 'menu' &&
              item.id === feedSubTab;
            return (
              <button
                key={`feed-nav-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (item.id === 'groups') {
                    onOpenGroups?.();
                  } else if (item.id === 'menu') {
                    onOpenOverflowMenu?.();
                  } else {
                    setFeedSubTab(item.id);
                  }
                }}
                className={`relative min-h-[48px] px-0.5 py-1.5 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'border-[#EC5A87] text-[#E14D7C]'
                    : 'border-transparent text-[#334155] hover:text-[#111b21]'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      active ? 'text-[#EC5A87]' : 'text-[#1E293B]'
                    }`}
                  />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#E14D7C] text-white text-[9px] font-mono-num font-bold flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[9.5px] font-semibold leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* BODY BY ACTIVE TOP TAB */}
      <div className="p-2.5 sm:p-3.5 space-y-3 bg-gradient-to-b from-[#FFF7FA] via-[#FFF4F8] to-[#FFEFF5]">
        {feedSubTab !== 'friends' &&
          searchText.trim().length > 0 &&
          (exactPhoneSearchStatus === 'searching' ||
            remoteSearchLoading ||
            searchMatchingPeers.length > 0) && (
            <section
              aria-label="Matching people and friends"
              className="rounded-2xl border border-[#F4C4D5] bg-white overflow-hidden shadow-2xs"
            >
              <div className="px-3.5 py-2 bg-[#FFF4F8] border-b border-[#F7D7E3] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#C23262]">
                  People &amp; Contacts ({searchMatchingPeers.length})
                </span>
                {searchMatchingPeers.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setFeedSubTab('friends')}
                    className="text-[11px] font-bold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all in Friends
                  </button>
                )}
              </div>
              {(exactPhoneSearchStatus === 'searching' || remoteSearchLoading) && (
                <div className="px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#54656f] border-b border-[#FAF0F4]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EC5A87]" />
                  <span>Searching contacts, @handles &amp; accounts...</span>
                </div>
              )}
              <div className="divide-y divide-[#FAF0F4]">
                {searchMatchingPeers.slice(0, 8).map((peer) => {
                  const displayName = peer.savedContactName || peer.name;
                  const safeInspectPeer =
                    peer.isSavedContact || savedContactIds?.has(peer.id)
                      ? peer
                      : toPublicSafePeer(peer);
                  const presence = formatPeerLastSeen(peer, nowMs);
                  const formattedHandle = formatGgHandle(
                    peer.ggHandle,
                    peer.name,
                    peer.id
                  );
                  return (
                    <div
                      key={`search-peer-${peer.id}`}
                      className="p-3 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectPeerProfile(safeInspectPeer)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <CustomerAvatar
                          photoDataUrl={peer.profilePhotoDataUrl}
                          name={displayName}
                          size={42}
                          showOnlineDot={presence.online}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#111b21] truncate flex items-center gap-1">
                            <span className="truncate">{displayName}</span>
                            {peer.kycVerified && <GgVerifiedBlueTick size={13} />}
                          </div>
                          <div className="text-[11px] text-[#667781] truncate">
                            {formattedHandle}
                            {peer.city ? ` · ${peer.city}` : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenPeerChat(peer)}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-3 text-[11px] font-bold text-white hover:bg-[#D94674] cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message</span>
                        </button>
                        {renderFriendStatusButton(peer, true)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        {feedSubTab === 'feed' && (
          <>
            {/* 1. Facebook-Style "What's on your mind?" Composer Row */}
            <section
              aria-label="Create post"
              className="rounded-2xl border border-[#F5DCE6] bg-white px-3 py-2.5 shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                <CustomerAvatar
                  photoDataUrl={loggedInCustomer.profilePhotoDataUrl}
                  name={loggedInCustomer.name}
                  size={38}
                />
                <button
                  type="button"
                  onClick={() => openPostComposerWithMode('text', false)}
                  className="flex-1 min-h-[40px] rounded-full border border-[#F1DAE3] bg-[#FAF7F9] hover:bg-[#FFF0F5] px-4 text-left text-xs sm:text-sm text-[#4B5563] transition-colors cursor-pointer truncate"
                >
                  What&apos;s on your mind?
                </button>
                <button
                  type="button"
                  onClick={() => openPostComposerWithMode('photo', true)}
                  aria-label="Share photo"
                  className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#FFF0F5] text-[#111b21] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
              </div>
            </section>

            {/* 2. Top Horizontal Stories Row (24-Hour Stories) */}
            <section
              aria-label="24-Hour Stories"
              className="rounded-2xl border border-[#F5DCE6] bg-white p-3 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
                <h2 className="text-sm font-bold text-[#111b21]">Stories</h2>
                <span className="text-[11px] font-mono-num text-[#8E6474]">
                  {activeStories.length} active
                </span>
              </div>

              <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 snap-x">
                {/* Create story Card */}
                <button
                  type="button"
                  onClick={() => storyFileInputRef.current?.click()}
                  className="snap-start shrink-0 w-[98px] h-[162px] rounded-2xl border border-[#F4D0DC] bg-[#FFF8FA] overflow-hidden flex flex-col hover:border-[#EC5A87] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="relative flex-1 w-full bg-[#FCE9F0] overflow-hidden">
                    {loggedInCustomer.profilePhotoDataUrl ? (
                      <img
                        src={getOptimizedMediaUrl(
                          loggedInCustomer.profilePhotoDataUrl,
                          'image'
                        )}
                        alt={loggedInCustomer.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#EC5A87] to-[#D94674] text-white text-xl font-bold">
                        {(loggedInCustomer.name || 'G').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="relative bg-white pt-4 pb-2 px-1.5 text-center">
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#EC5A87] text-white border-2 border-white flex items-center justify-center shadow-xs">
                      <Plus className="w-4 h-4" />
                    </span>
                    <span className="block text-[11px] font-bold text-[#111b21] truncate">
                      Create story
                    </span>
                  </div>
                </button>

                {/* Current user's active story card if published */}
                {myStoryGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewerAuthorId(myStoryGroup.authorId);
                      setViewerIndex(0);
                      setViewerProgressPct(0);
                      setViewerPaused(false);
                    }}
                    className="snap-start relative shrink-0 w-[98px] h-[162px] rounded-2xl overflow-hidden bg-slate-900 border-2 border-[#EC5A87] shadow-2xs active:scale-[0.98] transition-transform cursor-pointer text-left"
                  >
                    {myStoryGroup.stories[0].mediaType === 'video' ? (
                      <video
                        src={getOptimizedMediaUrl(
                          myStoryGroup.stories[0].mediaUrl,
                          'video'
                        )}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={getOptimizedMediaUrl(
                          myStoryGroup.stories[0].mediaUrl,
                          'image'
                        )}
                        alt="Your Story"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/20" />
                    <div className="absolute top-2.5 left-1/2 -translate-x-1/2 rounded-full ring-2 ring-[#EC5A87] p-0.5 bg-white/15">
                      <CustomerAvatar
                        photoDataUrl={loggedInCustomer.profilePhotoDataUrl}
                        name={loggedInCustomer.name}
                        size={36}
                      />
                    </div>
                    {myStoryGroup.stories.length > 1 && (
                      <span className="absolute top-2 right-2 text-[10px] font-mono-num font-bold text-white bg-black/55 px-1.5 py-0.5 rounded-md">
                        {myStoryGroup.stories.length}
                      </span>
                    )}
                    <div className="absolute bottom-2 left-2 right-2 text-center">
                      <div className="text-[11px] font-bold text-white truncate">
                        Your Story
                      </div>
                      <div className="text-[10px] text-white/80 font-mono-num">
                        {myStoryGroup.stories[0].viewCount || 0} views
                      </div>
                    </div>
                  </button>
                )}

                {/* Active 24h Contact Story Cards */}
                {contactStoryGroups.map((group) => {
                  const cover = group.stories[group.stories.length - 1];
                  return (
                    <button
                      key={`story-card-${group.authorId}`}
                      type="button"
                      onClick={() => {
                        setViewerAuthorId(group.authorId);
                        setViewerIndex(0);
                        setViewerProgressPct(0);
                        setViewerPaused(false);
                      }}
                      className={`snap-start relative shrink-0 w-[98px] h-[162px] rounded-2xl overflow-hidden bg-slate-900 shadow-2xs active:scale-[0.98] transition-transform cursor-pointer text-left border-2 ${
                        group.hasUnseen ? 'border-[#EC5A87]' : 'border-[#F4D0DC]'
                      }`}
                    >
                      {cover.mediaType === 'video' ? (
                        <video
                          src={getOptimizedMediaUrl(cover.mediaUrl, 'video')}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={getOptimizedMediaUrl(cover.mediaUrl, 'image')}
                          alt={group.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/20" />
                      <div
                        className={`absolute top-2.5 left-1/2 -translate-x-1/2 rounded-full ring-2 p-0.5 ${
                          group.hasUnseen ? 'ring-[#EC5A87]' : 'ring-white/80'
                        }`}
                      >
                        <CustomerAvatar
                          photoDataUrl={group.avatarUrl}
                          name={group.displayName}
                          size={36}
                        />
                      </div>
                      {group.stories.length > 1 && (
                        <span className="absolute top-2 right-2 text-[10px] font-mono-num font-bold text-white bg-black/55 px-1.5 py-0.5 rounded-md">
                          {group.stories.length}
                        </span>
                      )}
                      <div className="absolute bottom-2 left-2 right-2 text-center">
                        <div className="text-[11px] font-bold text-white line-clamp-2 leading-tight">
                          {group.displayName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Feed Mode Filter Strip */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#F5DCE6]">
                {(
                  [
                    { id: 'all', label: 'All Feed' },
                    { id: 'reels', label: 'Reels' },
                    { id: 'photos', label: 'Photos' },
                  ] as const
                ).map((tab) => {
                  const active = feedFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFeedFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#EC5A87] text-white'
                          : 'text-[#54656f] hover:text-[#111b21]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-[11px] font-mono-num text-[#8E6474] shrink-0">
                {filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'}
              </span>
            </div>

            {/* 4. Posts & Vertical Reels Feed */}
            {feedFilter === 'reels' ? (
              <div className="rounded-2xl border border-[#F4C4D5] bg-gradient-to-br from-[#FFF7FA] via-white to-[#EEF5FF] p-8 text-center space-y-3 shadow-2xs">
                <div className="w-14 h-14 rounded-2xl bg-[#FCE7EF] text-[#EC5A87] flex items-center justify-center mx-auto">
                  <Clapperboard className="w-7 h-7" />
                </div>
                <div className="inline-block rounded-full bg-[#1877F2]/10 text-[#1877F2] px-3.5 py-1 text-[11px] font-bold tracking-wide uppercase">
                  Upcoming
                </div>
                <div className="text-base font-bold text-[#111b21]">
                  Reels — Upcoming
                </div>
                <p className="text-xs text-[#667781] max-w-xs mx-auto leading-relaxed">
                  Short video Reels are coming soon to GG MESSAGE. Stay tuned for creative clips, music, and new ways to share!
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setFeedFilter('all')}
                    className="min-h-[40px] rounded-xl bg-[#EC5A87] px-5 py-2 text-xs font-bold text-white hover:bg-[#D94674] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Back to All Feed</span>
                  </button>
                </div>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-2xl border border-[#F5DCE6] bg-white p-7 text-center space-y-3">
                <Clapperboard className="w-9 h-9 text-[#D98BA6] mx-auto" />
                <div className="text-sm font-bold text-[#111b21]">
                  {feedFilter === 'photos'
                    ? 'No photo posts yet'
                    : 'Your Feed is quiet'}
                </div>
                <p className="text-xs text-[#667781] max-w-sm mx-auto leading-relaxed">
                  Share a photo or status update above — only your friends and saved GG MESSAGE contacts appear in your Feed.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openPostComposerWithMode('photo', true)}
                    className="min-h-[40px] rounded-xl bg-[#EC5A87] px-4 py-2 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Share Photo</span>
                  </button>
                  {matchedContactsList.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setFeedSubTab('friends')}
                      className="min-h-[40px] rounded-xl border border-[#F4D0DC] bg-[#FFF8FA] px-4 py-2 text-xs font-bold text-[#9F2952] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#EC5A87]" />
                      <span>Find Friends</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredPosts.map((post) => renderPostCard(post, 'feed'))}
                {hasMorePosts && onLoadMorePosts && (
                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMorePosts}
                      onClick={onLoadMorePosts}
                      className="min-h-[42px] rounded-xl border border-[#F2D5E0] bg-white px-5 py-2 text-xs font-bold text-[#9F2952] hover:bg-[#FFF5F8] disabled:opacity-50 cursor-pointer inline-flex items-center gap-2 shadow-2xs"
                    >
                      {loadingMorePosts ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading more posts...</span>
                        </>
                      ) : (
                        <span>Load more posts</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* FRIENDS TOP TAB */}
        {feedSubTab === 'friends' && (
          <div className="space-y-3.5">
            {/* Friends Header */}
            <div className="rounded-2xl border border-[#F5DCE6] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
              <div>
                <h2 className="text-sm font-bold text-[#111b21]">
                  Friends &amp; Contacts
                </h2>
                <p className="text-[11px] text-[#667781]">
                  Search by name or exact mobile number to add friends, chat, or call.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenContactsDirectory}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] px-3 text-xs font-bold text-[#C23262] hover:bg-[#FFE5EF] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sync / Import Contacts</span>
              </button>
            </div>

            {/* Exact Phone Match Result inside Friends */}
            {(exactPhoneSearchStatus !== 'idle' ||
              (exactPhoneMatchPeer && !blockedIds?.has(exactPhoneMatchPeer.id))) && (
              <section className="rounded-2xl border border-[#F4C4D5] bg-white overflow-hidden shadow-2xs">
                <div className="px-3.5 py-2 bg-[#FFF4F8] text-[11px] font-bold uppercase tracking-wider text-[#C23262]">
                  {exactPhoneSearchStatus === 'searching'
                    ? 'Searching Exact Phone Number...'
                    : exactPhoneMatchPeer && !blockedIds?.has(exactPhoneMatchPeer.id)
                      ? 'GG MESSAGE Account Found'
                      : 'Phone Number Lookup'}
                </div>
                {exactPhoneSearchStatus === 'searching' ? (
                  <div className="p-3.5 flex items-center gap-2 text-xs text-[#54656f]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#EC5A87]" />
                    <span>Checking registered accounts...</span>
                  </div>
                ) : exactPhoneMatchPeer && !blockedIds?.has(exactPhoneMatchPeer.id) ? (
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onInspectPeerProfile(exactPhoneMatchPeer)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <CustomerAvatar
                        photoDataUrl={exactPhoneMatchPeer.profilePhotoDataUrl}
                        name={
                          exactPhoneMatchPeer.savedContactName ||
                          exactPhoneMatchPeer.name
                        }
                        size={46}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#111b21] truncate flex items-center gap-1">
                          <span className="truncate">
                            {exactPhoneMatchPeer.savedContactName ||
                              exactPhoneMatchPeer.name}
                          </span>
                          {exactPhoneMatchPeer.kycVerified && (
                            <GgVerifiedBlueTick size={13} />
                          )}
                        </div>
                        <div className="text-[11px] font-bold text-[#E14D7C] truncate">
                          {formatGgHandle(
                            exactPhoneMatchPeer.ggHandle,
                            exactPhoneMatchPeer.name,
                            exactPhoneMatchPeer.id
                          )}
                        </div>
                        {exactPhoneMatchPeer.fullPhone && (
                          <div className="text-[11px] font-mono-num text-[#667781] truncate">
                            {exactPhoneMatchPeer.fullPhone}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderFriendStatusButton(exactPhoneMatchPeer)}
                      <button
                        type="button"
                        onClick={() => onOpenPeerChat(exactPhoneMatchPeer)}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#F4D0DC] bg-white px-3 text-xs font-bold text-[#111b21] hover:bg-[#FFF5F8] cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-[#EC5A87]" />
                        <span>Message</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 text-xs text-[#667781]">
                    No GG MESSAGE account registered for that number.
                  </div>
                )}
              </section>
            )}

            {/* Incoming Friend Requests */}
            {incomingFriendRequests.length > 0 && (
              <section className="rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs">
                <div className="px-3.5 py-2.5 bg-[#FFF4F8] border-b border-[#F7D7E3] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#C23262]">
                    Friend Requests ({incomingFriendRequests.length})
                  </span>
                </div>
                <div className="divide-y divide-[#FAF0F4]">
                  {incomingFriendRequests.map(({ conn, peer }) => {
                    const displayName = peer.savedContactName || peer.name;
                    const isBusy = busyPeerId === peer.id;
                    return (
                      <div
                        key={`in-req-${conn.id}`}
                        className="p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectPeerProfile(peer)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={displayName}
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#111b21] truncate">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-[#667781] truncate">
                              {formatGgHandle(peer.ggHandle, peer.name, peer.id)}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onRespondFriendRequest(conn, 'accepted', peer)
                            }
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-3 text-xs font-bold text-white hover:bg-[#D94674] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onRespondFriendRequest(conn, 'rejected', peer)
                            }
                            className="min-h-[38px] rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#54656f] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Sent Friend Requests */}
            {outgoingFriendRequests.length > 0 && (
              <section className="rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs">
                <div className="px-3.5 py-2.5 bg-[#FFF8FA] border-b border-[#F7E4EC]">
                  <span className="text-xs font-bold text-[#334155]">
                    Sent Requests ({outgoingFriendRequests.length})
                  </span>
                </div>
                <div className="divide-y divide-[#FAF0F4]">
                  {outgoingFriendRequests.map(({ conn, peer }) => {
                    const displayName = peer.savedContactName || peer.name;
                    return (
                      <div
                        key={`out-req-${conn.id}`}
                        className="p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectPeerProfile(peer)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={displayName}
                            size={42}
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#111b21] truncate">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-[#667781] truncate">
                              Request pending
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={busyPeerId === peer.id}
                          onClick={() => onCancelOrRemoveFriend(conn, displayName)}
                          className="min-h-[38px] rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#54656f] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Cancel Request
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Your Friends List */}
            <section className="rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs">
              <div className="px-3.5 py-2.5 bg-[#FFF4F8] border-b border-[#F7D7E3] flex items-center justify-between">
                <span className="text-xs font-bold text-[#C23262]">
                  Your Friends ({acceptedFriendItems.length})
                </span>
              </div>
              {acceptedFriendItems.length === 0 ? (
                <div className="p-5 text-center text-xs text-[#667781]">
                  No friends added yet. Tap &ldquo;Add Friend&rdquo; on any contact below or search a phone number above.
                </div>
              ) : (
                <div className="divide-y divide-[#FAF0F4]">
                  {acceptedFriendItems.map(({ conn, peer }) => {
                    const displayName = peer.savedContactName || peer.name;
                    const presence = formatPeerLastSeen(peer, nowMs);
                    return (
                      <div
                        key={`friend-row-${conn.id}`}
                        className="p-3.5 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectPeerProfile(peer)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={displayName}
                            size={44}
                            showOnlineDot={presence.online}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-sm font-bold text-[#111b21] truncate">
                                {displayName}
                              </span>
                              {peer.kycVerified && <GgVerifiedBlueTick size={14} />}
                            </div>
                            <div className="text-[11px] text-[#667781] truncate">
                              {presence.online
                                ? 'Active now'
                                : peer.city || formatGgHandle(peer.ggHandle, peer.name, peer.id)}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenPeerChat(peer)}
                            aria-label={`Message ${displayName}`}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-2.5 text-[11px] font-bold text-white hover:bg-[#D94674] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Message</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartPeerCall(peer, 'audio')}
                            aria-label={`Audio call ${displayName}`}
                            className="w-9 h-9 rounded-full hover:bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center cursor-pointer"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartPeerCall(peer, 'video')}
                            aria-label={`Video call ${displayName}`}
                            className="w-9 h-9 rounded-full hover:bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center cursor-pointer"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                          {confirmRemoveConnId === conn.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveConnId(null);
                                onCancelOrRemoveFriend(conn, displayName);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveConnId(conn.id)}
                              aria-label={`Unfriend ${displayName}`}
                              title="Unfriend"
                              className="w-9 h-9 rounded-full hover:bg-rose-50 text-[#667781] hover:text-rose-600 flex items-center justify-center cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Saved Contacts on GG MESSAGE (Not yet Friends) */}
            {discoverableContacts.length > 0 && (
              <section className="rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs">
                <div className="px-3.5 py-2.5 bg-[#FFF8FA] border-b border-[#F7E4EC]">
                  <span className="text-xs font-bold text-[#334155]">
                    Contacts You Can Add ({discoverableContacts.length})
                  </span>
                </div>
                <div className="divide-y divide-[#FAF0F4]">
                  {discoverableContacts.map((peer) => {
                    const displayName = peer.savedContactName || peer.name;
                    return (
                      <div
                        key={`disc-peer-${peer.id}`}
                        className="p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectPeerProfile(peer)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={displayName}
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">{displayName}</span>
                              {peer.kycVerified && <GgVerifiedBlueTick size={13} />}
                            </div>
                            <div className="text-[11px] text-[#667781] truncate">
                              {peer.city || formatGgHandle(peer.ggHandle, peer.name, peer.id)}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {renderFriendStatusButton(peer, true)}
                          <button
                            type="button"
                            onClick={() => onOpenPeerChat(peer)}
                            aria-label={`Message ${displayName}`}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#F4D0DC] bg-white hover:bg-[#FFF5F8] px-2.5 text-xs font-bold text-[#C23262] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#EC5A87]" />
                            <span>Message</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* People You May Know (Suggested Profiles) */}
            {suggestedPeopleList.length > 0 && (
              <section className="rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs">
                <div className="px-3.5 py-2.5 bg-[#FFF8FA] border-b border-[#F7E4EC] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#334155]">
                    People You May Know
                  </span>
                </div>
                <div className="divide-y divide-[#FAF0F4]">
                  {suggestedPeopleList.map((peer) => {
                    const displayName = peer.savedContactName || peer.name;
                    return (
                      <div
                        key={`sug-peer-${peer.id}`}
                        className="p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectPeerProfile(toPublicSafePeer(peer))}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={displayName}
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">{displayName}</span>
                              {peer.kycVerified && <GgVerifiedBlueTick size={13} />}
                            </div>
                            <div className="text-[11px] text-[#667781] truncate">
                              {[peer.district || peer.city, peer.country]
                                .filter(Boolean)
                                .join(', ') ||
                                formatGgHandle(peer.ggHandle, peer.name, peer.id)}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {renderFriendStatusButton(peer, true)}
                          <button
                            type="button"
                            onClick={() => onOpenPeerChat(peer)}
                            aria-label={`Message ${displayName}`}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-[#F4D0DC] bg-white hover:bg-[#FFF5F8] px-2.5 text-[11px] font-bold text-[#C23262] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#EC5A87]" />
                            <span>Message</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* VIDEOS / REELS TOP TAB */}
        {feedSubTab === 'videos' && (
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-[#F4C4D5] bg-gradient-to-br from-[#FFF7FA] via-white to-[#EEF5FF] p-8 sm:p-10 text-center space-y-3.5 shadow-2xs">
              <div className="w-16 h-16 rounded-2xl bg-[#FCE7EF] text-[#EC5A87] flex items-center justify-center mx-auto shadow-2xs">
                <Clapperboard className="w-8 h-8" />
              </div>
              <div className="inline-block rounded-full bg-[#1877F2]/10 text-[#1877F2] px-4 py-1 text-xs font-bold tracking-wide uppercase">
                Upcoming
              </div>
              <h2 className="text-lg font-extrabold text-[#111b21]">
                Reels &amp; Short Videos — Upcoming
              </h2>
              <p className="text-xs sm:text-sm text-[#667781] max-w-sm mx-auto leading-relaxed">
                Reels is launching soon on GG MESSAGE! You&apos;ll be able to watch and share short vertical videos with friends and contacts right here.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setFeedSubTab('feed')}
                  className="min-h-[42px] rounded-xl bg-[#EC5A87] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#D94674] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Home className="w-4 h-4" />
                  <span>Back to Feed</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* NOTIFICATIONS TOP TAB */}
        {feedSubTab === 'notifications' && (
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-[#F5DCE6] bg-white p-3.5 flex items-center justify-between gap-2 shadow-2xs">
              <div>
                <h2 className="text-sm font-bold text-[#111b21]">
                  Notifications
                </h2>
                <p className="text-[11px] text-[#667781]">
                  Friend requests, likes, and comments from GG MESSAGE
                </p>
              </div>
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  disabled={markingAllRead}
                  onClick={() => void handleMarkAllNotificationsRead()}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] px-3 text-[11px] font-bold text-[#C23262] hover:bg-[#FFE5EF] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{markingAllRead ? 'Clearing...' : 'Mark all read'}</span>
                </button>
              )}
            </div>

            {mergedNotifications.length === 0 ? (
              <div className="rounded-2xl border border-[#F5DCE6] bg-white p-8 text-center space-y-2.5">
                <Bell className="w-9 h-9 text-[#D98BA6] mx-auto" />
                <div className="text-sm font-bold text-[#111b21]">
                  You&apos;re all caught up
                </div>
                <p className="text-xs text-[#667781] max-w-xs mx-auto">
                  Friend requests, post likes, and replies will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#F5DCE6] bg-white divide-y divide-[#FAF0F4] overflow-hidden shadow-2xs">
                {mergedNotifications.map((notif) => {
                  const actorMeta = resolveAuthorMeta(
                    notif.actorId,
                    notif.actorName,
                    notif.actorAvatar
                  );
                  const pendingConn =
                    notif.type === 'friend_request'
                      ? connections.find(
                          (c) =>
                            c.status === 'pending' &&
                            c.receiverId === myId &&
                            (c.id === notif.connectionId ||
                              c.requesterId === notif.actorId)
                        )
                      : undefined;
                  const actorPeer = peersById.get(notif.actorId) || {
                    id: notif.actorId,
                    name: actorMeta.name,
                    profilePhotoDataUrl: actorMeta.avatar,
                  };

                  return (
                    <div
                      key={`notif-${notif.id}`}
                      className={`p-3.5 transition-colors ${
                        notif.read ? 'bg-white' : 'bg-[#FFF5F8]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => void handleNotificationTap(notif)}
                          className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative shrink-0">
                            <CustomerAvatar
                              photoDataUrl={actorMeta.avatar}
                              name={actorMeta.name}
                              size={42}
                            />
                            <span
                              className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center text-white ${
                                notif.type === 'post_like'
                                  ? 'bg-rose-600'
                                  : notif.type === 'post_comment'
                                    ? 'bg-sky-600'
                                    : notif.type === 'friend_accepted'
                                      ? 'bg-emerald-600'
                                      : 'bg-[#EC5A87]'
                              }`}
                            >
                              {notif.type === 'post_like' ? (
                                <Heart className="w-2.5 h-2.5 fill-white" />
                              ) : notif.type === 'post_comment' ? (
                                <MessageCircle className="w-2.5 h-2.5" />
                              ) : notif.type === 'friend_accepted' ? (
                                <UserCheck className="w-2.5 h-2.5" />
                              ) : (
                                <UserPlus className="w-2.5 h-2.5" />
                              )}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm text-[#111b21] leading-snug">
                              <span className="font-bold inline-flex items-center gap-1 align-middle">
                                <span>{actorMeta.name}</span>
                                {actorMeta.kycVerified && <GgVerifiedBlueTick size={12} />}
                              </span>{' '}
                              <span className="text-[#334155]">
                                {notif.type === 'friend_request'
                                  ? 'sent you a friend request.'
                                  : notif.type === 'friend_accepted'
                                    ? 'accepted your friend request.'
                                    : notif.type === 'post_like'
                                      ? 'liked your post.'
                                      : 'commented on your post.'}
                              </span>
                            </div>
                            {notif.type === 'post_comment' && notif.previewText && (
                              <p className="text-[11px] text-[#54656f] truncate mt-0.5">
                                {notif.previewText}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-[#667781]">
                              <span>{formatRelativeTime(notif.createdAt, nowMs)}</span>
                              {!notif.read && (
                                <span className="w-2 h-2 rounded-full bg-[#EC5A87]" />
                              )}
                            </div>
                          </div>
                        </button>
                      </div>

                      {pendingConn && (
                        <div className="flex items-center gap-2 mt-2.5 pl-[54px]">
                          <button
                            type="button"
                            disabled={busyPeerId === notif.actorId}
                            onClick={() => {
                              if (!notif.read && !notif.id.startsWith('pending-req-')) {
                                void api.markGgNotificationRead(notif.id);
                              }
                              onRespondFriendRequest(pendingConn, 'accepted', actorPeer);
                            }}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-3.5 text-xs font-bold text-white hover:bg-[#D94674] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyPeerId === notif.actorId}
                            onClick={() => {
                              if (!notif.read && !notif.id.startsWith('pending-req-')) {
                                void api.markGgNotificationRead(notif.id);
                              }
                              onRespondFriendRequest(pendingConn, 'rejected', actorPeer);
                            }}
                            className="min-h-[36px] rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#54656f] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!notif.read && !notif.id.startsWith('pending-req-')) {
                                void api.markGgNotificationRead(notif.id);
                              }
                              onInspectPeerProfile(toPublicSafePeer(actorPeer));
                            }}
                            className="min-h-[36px] rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] px-3 text-xs font-semibold text-[#C23262] hover:bg-[#FFE5EF] cursor-pointer"
                          >
                            View Profile
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* --- PORTAL MODALS --- */}

      {/* A. Full-Screen 24h Story Viewer */}
      {canPortal &&
        currentViewerGroup &&
        currentViewedStory &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Story viewer"
            className="fixed inset-0 z-[10015] bg-black text-white flex flex-col select-none"
          >
            {/* Top multi-segment progress bars */}
            <div className="shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 z-20 space-y-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent">
              <div className="flex items-center gap-1">
                {currentViewerGroup.stories.map((st, idx) => {
                  const pct =
                    idx < viewerIndex
                      ? 100
                      : idx > viewerIndex
                        ? 0
                        : viewerProgressPct;
                  return (
                    <div
                      key={`seg-${st.id}`}
                      className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
                    >
                      <div
                        className="h-full bg-white transition-[width] duration-75"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                {(() => {
                  const isOwnStory = currentViewerGroup.authorId === myId;
                  const storyInspectPeer = !isOwnStory
                    ? toPublicSafePeer(
                        peersById.get(currentViewerGroup.authorId) || {
                          id: currentViewerGroup.authorId,
                          name: currentViewerGroup.displayName,
                          profilePhotoDataUrl: currentViewerGroup.avatarUrl,
                          kycVerified: currentViewerGroup.kycVerified,
                        }
                      )
                    : null;
                  return (
                    <button
                      type="button"
                      disabled={!storyInspectPeer}
                      onClick={() => {
                        if (!storyInspectPeer) return;
                        const aud = storyAudioRef.current;
                        if (aud) {
                          aud.pause();
                          try {
                            aud.currentTime = 0;
                          } catch {
                            // Ignore
                          }
                        }
                        setViewerAuthorId(null);
                        setViewersListOpen(false);
                        setConfirmDeleteStoryId(null);
                        onInspectPeerProfile(storyInspectPeer);
                      }}
                      className={`flex items-center gap-2.5 min-w-0 text-left ${
                        storyInspectPeer ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                      }`}
                    >
                      <CustomerAvatar
                        photoDataUrl={currentViewerGroup.avatarUrl}
                        name={currentViewerGroup.displayName}
                        size={36}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                          <span className="truncate">{currentViewerGroup.displayName}</span>
                          {currentViewerGroup.kycVerified && <GgVerifiedBlueTick size={12} />}
                        </div>
                        <div className="text-[11px] text-white/75">
                          {formatRelativeTime(currentViewedStory.createdAt, nowMs)}
                        </div>
                      </div>
                    </button>
                  );
                })()}

                <div className="flex items-center gap-1 shrink-0">
                  {(currentViewedStory.mediaType === 'video' ||
                    Boolean(currentViewedStory.audioUrl)) && (
                    <button
                      type="button"
                      onClick={() => setViewerMuted((m) => !m)}
                      aria-label={viewerMuted ? 'Unmute story' : 'Mute story'}
                      className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    >
                      {viewerMuted ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setViewerPaused((p) => !p)}
                    aria-label={viewerPaused ? 'Resume story' : 'Pause story'}
                    className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  >
                    {viewerPaused ? (
                      <Play className="w-4 h-4" />
                    ) : (
                      <Pause className="w-4 h-4" />
                    )}
                  </button>

                  {currentViewedStory.authorId === myId && (
                    confirmDeleteStoryId === currentViewedStory.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteViewedStory(currentViewedStory.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStoryId(currentViewedStory.id)}
                        aria-label="Delete story"
                        className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const aud = storyAudioRef.current;
                      if (aud) {
                        aud.pause();
                        try {
                          aud.currentTime = 0;
                        } catch {
                          // Ignore
                        }
                      }
                      setViewerAuthorId(null);
                      setViewersListOpen(false);
                      setConfirmDeleteStoryId(null);
                    }}
                    aria-label="Close story viewer"
                    className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {currentViewedStory.audioUrl && (
                <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-white/90">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Music className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                    <span className="font-semibold truncate">
                      {currentViewedStory.audioTitle || 'Music Clip'}
                    </span>
                    {typeof currentViewedStory.audioStartSec === 'number' &&
                      typeof currentViewedStory.audioEndSec === 'number' &&
                      currentViewedStory.audioEndSec > currentViewedStory.audioStartSec && (
                        <>
                          <span aria-hidden="true" className="text-white/50">
                            ·
                          </span>
                          <span className="font-mono-num text-white/75 shrink-0">
                            {formatAudioTimestamp(currentViewedStory.audioStartSec)}–
                            {formatAudioTimestamp(currentViewedStory.audioEndSec)}
                          </span>
                        </>
                      )}
                  </div>
                  {storyAudioError && (
                    <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                      {storyAudioError}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Attached Story Audio Player (Hidden, Strictly Trim-Bounded) */}
            {currentViewedStory.audioUrl && (
              <audio
                key={`story-aud-${currentViewedStory.id}`}
                ref={storyAudioRef}
                src={currentViewedStory.audioUrl}
                muted={viewerMuted}
                preload="auto"
                playsInline
                onLoadedMetadata={(e) => {
                  const aud = e.currentTarget;
                  const clipStart = Math.max(0, Number(currentViewedStory.audioStartSec) || 0);
                  try {
                    aud.currentTime = Math.min(
                      clipStart,
                      Math.max(0, (aud.duration || clipStart) - 0.2)
                    );
                  } catch {
                    // Ignore seek errors
                  }
                  if (!viewerPaused && !viewersListOpen && !confirmDeleteStoryId) {
                    void aud.play().catch(() => undefined);
                  }
                }}
                onTimeUpdate={(e) => {
                  const aud = e.currentTarget;
                  const clipStart = Math.max(0, Number(currentViewedStory.audioStartSec) || 0);
                  const hasEnd =
                    typeof currentViewedStory.audioEndSec === 'number' &&
                    currentViewedStory.audioEndSec > clipStart;
                  const clipEnd = hasEnd
                    ? Math.min(
                        currentViewedStory.audioEndSec!,
                        Number.isFinite(aud.duration) && aud.duration > 0
                          ? aud.duration
                          : currentViewedStory.audioEndSec!
                      )
                    : Number.isFinite(aud.duration) && aud.duration > 0
                      ? aud.duration
                      : clipStart + 30;
                  if (aud.currentTime >= clipEnd - 0.05) {
                    try {
                      aud.currentTime = clipStart;
                    } catch {
                      // Ignore
                    }
                  }
                }}
                onEnded={(e) => {
                  if (viewerPaused || viewersListOpen) return;
                  const aud = e.currentTarget;
                  const clipStart = Math.max(0, Number(currentViewedStory.audioStartSec) || 0);
                  try {
                    aud.currentTime = clipStart;
                    void aud.play().catch(() => undefined);
                  } catch {
                    // Ignore
                  }
                }}
                onError={() => {
                  setStoryAudioError('Audio unavailable');
                }}
                className="hidden"
              />
            )}

            {/* Center Story Media + Tap-to-skip Zones */}
            <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
              {currentViewedStory.mediaType === 'video' ? (
                <video
                  key={currentViewedStory.id}
                  ref={storyVideoRef}
                  src={getOptimizedMediaUrl(currentViewedStory.mediaUrl, 'video')}
                  autoPlay
                  playsInline
                  muted={viewerMuted}
                  onEnded={advanceViewerNext}
                  className="max-h-full max-w-full w-full h-full object-contain"
                />
              ) : (
                <img
                  key={currentViewedStory.id}
                  src={getOptimizedMediaUrl(currentViewedStory.mediaUrl, 'image')}
                  alt={currentViewedStory.caption || currentViewerGroup.displayName}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full w-full h-full object-contain"
                />
              )}

              {/* Tap Left / Right invisible skip areas */}
              <button
                type="button"
                aria-label="Previous story"
                onClick={advanceViewerPrev}
                className="absolute inset-y-0 left-0 w-[30%] z-10 cursor-pointer"
              />
              <button
                type="button"
                aria-label="Next story"
                onClick={advanceViewerNext}
                className="absolute inset-y-0 right-0 w-[70%] z-10 cursor-pointer"
              />

              {/* Visual desktop prev/next arrows */}
              <button
                type="button"
                aria-label="Previous story"
                onClick={advanceViewerPrev}
                className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next story"
                onClick={advanceViewerNext}
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {currentViewedStory.caption && (
                <div className="pointer-events-none absolute bottom-4 inset-x-4 z-20 text-center">
                  <span className="inline-block max-w-md rounded-xl bg-black/65 backdrop-blur-xs px-3.5 py-2 text-xs sm:text-sm text-white">
                    {currentViewedStory.caption}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom View Count & Reply Bar */}
            <div className="shrink-0 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/85 via-black/55 to-transparent z-20 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (currentViewedStory.authorId === myId) {
                    setViewersListOpen((v) => !v);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-xs font-mono-num text-white shrink-0 ${
                  currentViewedStory.authorId === myId ? 'cursor-pointer hover:bg-white/25' : 'cursor-default'
                }`}
              >
                <Eye className="w-4 h-4" />
                <span>
                  {Number(currentViewedStory.viewCount ?? currentViewedStory.viewedByIds?.length) || 0}
                </span>
              </button>

              {currentViewedStory.authorId !== myId && (
                <form
                  onSubmit={(e) => void handleSendStoryReply(e)}
                  className="flex-1 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={viewerReplyText}
                    onFocus={() => setViewerPaused(true)}
                    onBlur={() => setViewerPaused(false)}
                    onChange={(e) => setViewerReplyText(e.target.value)}
                    placeholder={`Reply to ${currentViewerGroup.displayName}...`}
                    className="flex-1 min-h-[40px] rounded-full border border-white/30 bg-white/10 px-3.5 text-xs text-white placeholder:text-white/65 focus:outline-none focus:border-white"
                  />
                  <button
                    type="submit"
                    disabled={viewerReplySending || !viewerReplyText.trim()}
                    aria-label="Send story reply"
                    className="min-h-[40px] min-w-[40px] rounded-full bg-[#0F4C5C] text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    {viewerReplySending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              )}
            </div>

            {/* Story Viewers Sheet (Own Story) */}
            {viewersListOpen && currentViewedStory.authorId === myId && (
              <div
                onClick={() => setViewersListOpen(false)}
                className="absolute inset-0 z-30 bg-black/60 flex items-end justify-center"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md max-h-[55dvh] rounded-t-3xl bg-white text-[#111b21] flex flex-col overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
                    <span className="text-sm font-bold">
                      Viewed by {(currentViewedStory.viewedByIds || []).length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewersListOpen(false)}
                      className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
                    {(currentViewedStory.viewedByIds || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#667781]">
                        No views yet. Contacts who open your 24-hour story will appear here.
                      </div>
                    ) : (
                      (currentViewedStory.viewedByIds || []).map((vid) => {
                        const meta = resolveAuthorMeta(vid, 'Contact');
                        const viewerInspectPeer =
                          vid !== myId
                            ? toPublicSafePeer(
                                peersById.get(vid) || {
                                  id: vid,
                                  name: meta.name,
                                  profilePhotoDataUrl: meta.avatar,
                                  kycVerified: meta.kycVerified,
                                }
                              )
                            : null;
                        return (
                          <button
                            key={`viewer-${vid}`}
                            type="button"
                            disabled={!viewerInspectPeer}
                            onClick={() => {
                              if (!viewerInspectPeer) return;
                              const aud = storyAudioRef.current;
                              if (aud) {
                                aud.pause();
                                try {
                                  aud.currentTime = 0;
                                } catch {
                                  // Ignore
                                }
                              }
                              setViewersListOpen(false);
                              setViewerAuthorId(null);
                              onInspectPeerProfile(viewerInspectPeer);
                            }}
                            className="w-full px-4 py-2.5 flex items-center gap-2.5 text-left hover:bg-[#F8FAFC] cursor-pointer disabled:cursor-default"
                          >
                            <CustomerAvatar
                              photoDataUrl={meta.avatar}
                              name={meta.name}
                              size={36}
                            />
                            <span className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">{meta.name}</span>
                              {meta.kycVerified && <GgVerifiedBlueTick size={11} />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}

      {/* B. Add 24h Story Modal */}
      {canPortal &&
        storyComposerOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add 24-hour story"
            onClick={() => {
              if (!storyBusyStage) {
                resetStoryComposer();
                setStoryComposerOpen(false);
              }
            }}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
            >
              <input
                ref={storyAudioInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.opus,.flac,.3gp"
                className="hidden"
                onChange={(e) => void handlePickStoryAudio(e)}
              />

              <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111b21]">
                    Add 24-Hour Story
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    Auto-expires after 24 hours · Visible to matched contacts
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(storyBusyStage)}
                  onClick={() => {
                    resetStoryComposer();
                    setStoryComposerOpen(false);
                  }}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                {storyDraftPreviewUrl && (
                  <div className="relative rounded-2xl overflow-hidden bg-slate-950 max-h-[260px] flex items-center justify-center">
                    {storyDraftType === 'video' ? (
                      <video
                        src={storyDraftPreviewUrl}
                        controls
                        playsInline
                        className="max-h-[260px] w-full object-contain"
                      />
                    ) : (
                      <img
                        src={storyDraftPreviewUrl}
                        alt="Story preview"
                        className="max-h-[260px] w-full object-contain"
                      />
                    )}
                    {storyAudioFile && (
                      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/65 backdrop-blur-xs px-2.5 py-1 text-[11px] font-semibold text-white max-w-full truncate">
                          <Music className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                          <span className="truncate">{storyAudioTitle || 'Music Clip'}</span>
                          <span aria-hidden="true" className="text-white/50">
                            ·
                          </span>
                          <span className="font-mono-num shrink-0">
                            {formatAudioTimestamp(storyAudioStartSec)}–
                            {formatAudioTimestamp(storyAudioEndSec)}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                  maxLength={300}
                  placeholder="Add a caption (optional)..."
                  className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] px-3.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                />

                {/* Device Music Picker & Clip Trimmer */}
                {!storyAudioFile ? (
                  <button
                    type="button"
                    disabled={Boolean(storyBusyStage) || storyAudioLoading}
                    onClick={() => storyAudioInputRef.current?.click()}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0F4C5C] px-3.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#0F4C5C]/10 text-[#0F4C5C] flex items-center justify-center shrink-0">
                        {storyAudioLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Music className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21]">
                          {storyAudioLoading ? 'Reading audio track...' : 'Add Music'}
                        </div>
                        <div className="text-[11px] text-[#667781] truncate">
                          Pick device audio (.mp3, .m4a, .wav, .ogg) &amp; trim clip
                        </div>
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                  </button>
                ) : (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 space-y-2.5">
                    {storyAudioPreviewUrl && (
                      <audio
                        ref={storyPreviewAudioRef}
                        src={storyAudioPreviewUrl}
                        preload="auto"
                        onTimeUpdate={(e) => {
                          const aud = e.currentTarget;
                          setStoryAudioPreviewTimeSec(aud.currentTime);
                          if (aud.currentTime >= storyAudioEndSec - 0.05) {
                            try {
                              aud.currentTime = storyAudioStartSec;
                            } catch {
                              // Ignore
                            }
                          }
                        }}
                        onPause={() => setStoryAudioPreviewPlaying(false)}
                        onPlay={() => setStoryAudioPreviewPlaying(true)}
                        onEnded={() => {
                          const aud = storyPreviewAudioRef.current;
                          if (aud) {
                            try {
                              aud.currentTime = storyAudioStartSec;
                            } catch {
                              // Ignore
                            }
                          }
                          setStoryAudioPreviewPlaying(false);
                        }}
                        className="hidden"
                      />
                    )}

                    {/* Track Header & Actions */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={handleToggleStoryAudioPreview}
                          aria-label={
                            storyAudioPreviewPlaying
                              ? 'Pause music preview'
                              : 'Preview selected clip'
                          }
                          className="min-h-[40px] min-w-[40px] rounded-full bg-[#0F4C5C] text-white flex items-center justify-center shrink-0 hover:bg-[#0c3e4b] cursor-pointer"
                        >
                          {storyAudioPreviewPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            value={storyAudioTitle}
                            onChange={(e) => setStoryAudioTitle(e.target.value)}
                            maxLength={120}
                            aria-label="Track title"
                            className="w-full bg-transparent text-xs font-bold text-[#111b21] border-b border-transparent focus:border-[#0F4C5C] focus:outline-none truncate"
                          />
                          <div className="flex items-center gap-1.5 text-[11px] text-[#667781] font-mono-num">
                            <span>Total {formatAudioTimestamp(storyAudioDurationSec)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatBytesShort(storyAudioFile.size)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(storyBusyStage)}
                          onClick={() => storyAudioInputRef.current?.click()}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[11px] font-semibold text-[#111b21] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(storyBusyStage)}
                          onClick={clearStoryAudio}
                          aria-label="Remove music"
                          className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Visual Track Bar Highlighting Selected [Start, End] Clip */}
                    {storyAudioDurationSec > 0 && (
                      <div className="space-y-1.5">
                        <div
                          onClick={handleTimelineJump}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowRight') {
                              handleStoryAudioStartChange(storyAudioStartSec + 1);
                            } else if (e.key === 'ArrowLeft') {
                              handleStoryAudioStartChange(storyAudioStartSec - 1);
                            }
                          }}
                          aria-label="Tap audio bar to position clip start"
                          className="relative h-8 rounded-lg bg-[#E2E8F0] overflow-hidden cursor-pointer select-none"
                        >
                          {/* Subtle static bar ticks */}
                          <div
                            className="absolute inset-y-0 bg-[#0F4C5C]/25 border-x-2 border-[#0F4C5C]"
                            style={{
                              left: `${Math.min(100, (storyAudioStartSec / storyAudioDurationSec) * 100)}%`,
                              width: `${Math.max(
                                4,
                                ((storyAudioEndSec - storyAudioStartSec) /
                                  storyAudioDurationSec) *
                                  100
                              )}%`,
                            }}
                          />
                          {storyAudioPreviewPlaying && (
                            <div
                              className="absolute inset-y-0 w-0.5 bg-[#0F4C5C]"
                              style={{
                                left: `${Math.min(
                                  100,
                                  Math.max(0, (storyAudioPreviewTimeSec / storyAudioDurationSec) * 100)
                                )}%`,
                              }}
                            />
                          )}
                          <div className="relative z-10 h-full px-2.5 flex items-center justify-between text-[10px] font-mono-num font-bold text-[#0F172A]">
                            <span>0:00</span>
                            <span className="inline-flex items-center gap-1">
                              <Scissors className="w-3 h-3 text-[#0F4C5C]" />
                              <span>
                                {formatAudioTimestamp(storyAudioStartSec)} –{' '}
                                {formatAudioTimestamp(storyAudioEndSec)} ·{' '}
                                {Math.max(1, Math.round(storyAudioEndSec - storyAudioStartSec))}s
                              </span>
                            </span>
                            <span>{formatAudioTimestamp(storyAudioDurationSec)}</span>
                          </div>
                        </div>

                        {/* Start & End Range Sliders */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                          <label className="block space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#334155]">
                              <span>Start</span>
                              <span className="font-mono-num text-[#0F4C5C]">
                                {formatAudioTimestamp(storyAudioStartSec)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(
                                0,
                                Math.round(
                                  (storyAudioDurationSec -
                                    Math.min(MIN_STORY_AUDIO_CLIP_SEC, storyAudioDurationSec)) *
                                    10
                                ) / 10
                              )}
                              step={0.5}
                              value={storyAudioStartSec}
                              disabled={Boolean(storyBusyStage) || storyAudioDurationSec <= MIN_STORY_AUDIO_CLIP_SEC}
                              onChange={(e) =>
                                handleStoryAudioStartChange(Number(e.target.value))
                              }
                              className="w-full accent-[#0F4C5C] h-5 cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#334155]">
                              <span>End (up to 30s)</span>
                              <span className="font-mono-num text-[#0F4C5C]">
                                {formatAudioTimestamp(storyAudioEndSec)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={
                                Math.round(
                                  Math.min(
                                    storyAudioDurationSec,
                                    storyAudioStartSec +
                                      Math.min(MIN_STORY_AUDIO_CLIP_SEC, storyAudioDurationSec)
                                  ) * 10
                                ) / 10
                              }
                              max={
                                Math.round(
                                  Math.min(
                                    storyAudioDurationSec,
                                    storyAudioStartSec + MAX_STORY_AUDIO_CLIP_SEC
                                  ) * 10
                                ) / 10
                              }
                              step={0.5}
                              value={storyAudioEndSec}
                              disabled={Boolean(storyBusyStage) || storyAudioDurationSec <= MIN_STORY_AUDIO_CLIP_SEC}
                              onChange={(e) =>
                                handleStoryAudioEndChange(Number(e.target.value))
                              }
                              className="w-full accent-[#0F4C5C] h-5 cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#667781]">
                          <span>
                            Selected clip:{' '}
                            <strong className="text-[#111b21] font-mono-num">
                              {Math.max(1, Math.round(storyAudioEndSec - storyAudioStartSec))}s
                            </strong>
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(storyBusyStage)}
                            onClick={() => handleStoryAudioStartChange(0)}
                            className="inline-flex items-center gap-1 font-semibold text-[#0F4C5C] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset to 0:00</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {storyBusyStage && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#0F4C5C] font-semibold">
                      <span>{storyBusyStage}</span>
                      <span className="font-mono-num">{storyBusyPct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
                      <div
                        className="h-full bg-[#0F4C5C] transition-all"
                        style={{ width: `${storyBusyPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {storyError && (
                  <p className="text-xs text-rose-600 font-medium">{storyError}</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(storyBusyStage)}
                    onClick={() => storyFileInputRef.current?.click()}
                    className="min-h-[44px] rounded-xl border border-[#D1D5DB] px-3.5 text-xs font-bold text-[#111b21] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
                  >
                    Change Media
                  </button>
                  <button
                    type="button"
                    disabled={!storyDraftFile || Boolean(storyBusyStage) || storyAudioLoading}
                    onClick={() => void handlePublishStory()}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold hover:bg-[#0c3e4b] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {storyBusyStage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Publishing...</span>
                      </>
                    ) : (
                      <span>Share Story</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* C. Create Post / Vertical Reel Modal */}
      {canPortal &&
        postComposerOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create feed post"
            onClick={() => {
              if (!postBusyStage) {
                resetPostComposer();
                setPostComposerOpen(false);
              }
            }}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
            >
              <input
                ref={postPhotoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePickPostPhoto(e)}
              />
              <input
                ref={postReelInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => void handlePickPostReel(e)}
              />

              <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111b21]">
                    Create Post
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    Photos auto-compress (~80–100KB) · Reels compress before upload
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(postBusyStage)}
                  onClick={() => {
                    resetPostComposer();
                    setPostComposerOpen(false);
                  }}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                {/* Mode selector */}
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F3F4F6]">
                  {(
                    [
                      { id: 'text', label: 'Text' },
                      { id: 'photo', label: 'Photo (~90KB)' },
                      { id: 'reel', label: 'Reels Video' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={Boolean(postBusyStage)}
                      onClick={() => {
                        setPostDraftKind(m.id);
                        if (m.id === 'text') {
                          if (postDraftPreviewUrl) URL.revokeObjectURL(postDraftPreviewUrl);
                          setPostDraftPreviewUrl('');
                          setPostDraftFile(null);
                          setPostMediaStats(null);
                        }
                      }}
                      className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        postDraftKind === m.id
                          ? 'bg-white text-[#0F4C5C] shadow-2xs'
                          : 'text-[#54656f]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#54656f]">Post Privacy</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'public', label: 'Public', icon: Globe },
                        { id: 'friends', label: 'Friends Only', icon: Users },
                        { id: 'contacts', label: 'Contacts', icon: UserCheck },
                        { id: 'only_me', label: 'Only Me', icon: Lock },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={`feed-priv-${opt.id}`}
                          type="button"
                          disabled={Boolean(postBusyStage)}
                          onClick={() => setPostDraftPrivacy(opt.id)}
                          className={`min-h-[36px] rounded-full border px-2.5 flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer ${
                            postDraftPrivacy === opt.id
                              ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                              : 'border-[#E5E7EB] bg-white text-[#54656f]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={postDraftText}
                  onChange={(e) => setPostDraftText(e.target.value)}
                  maxLength={3000}
                  placeholder={
                    postDraftKind === 'reel'
                      ? 'Describe your Reel...'
                      : `What's on your mind, ${(loggedInCustomer.name || 'Friend').split(' ')[0]}?`
                  }
                  className="w-full rounded-2xl border border-[#D1D5DB] p-3 text-sm text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:outline-none resize-none"
                />

                {postDraftKind !== 'text' && (
                  <div className="space-y-2">
                    {postDraftPreviewUrl ? (
                      <div className="relative rounded-2xl overflow-hidden bg-slate-950 max-h-[300px] flex items-center justify-center">
                        {postDraftKind === 'reel' ? (
                          <video
                            src={postDraftPreviewUrl}
                            controls
                            playsInline
                            className="max-h-[300px] w-full object-contain"
                          />
                        ) : (
                          <img
                            src={postDraftPreviewUrl}
                            alt="Post preview"
                            className="max-h-[300px] w-full object-contain"
                          />
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(postBusyStage)}
                        onClick={() =>
                          postDraftKind === 'reel'
                            ? postReelInputRef.current?.click()
                            : postPhotoInputRef.current?.click()
                        }
                        className="w-full rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#0F4C5C] bg-[#F8FAFC] p-6 text-center space-y-1.5 cursor-pointer"
                      >
                        {postDraftKind === 'reel' ? (
                          <Clapperboard className="w-7 h-7 text-rose-600 mx-auto" />
                        ) : (
                          <ImageIcon className="w-7 h-7 text-emerald-600 mx-auto" />
                        )}
                        <div className="text-xs font-bold text-[#111b21]">
                          {postDraftKind === 'reel'
                            ? 'Select vertical Reels video (up to 60s)'
                            : 'Select a photo from your device'}
                        </div>
                        <div className="text-[11px] text-[#667781]">
                          {postDraftKind === 'reel'
                            ? 'Automatically compressed before uploading'
                            : 'Automatically compressed to ~80–100KB'}
                        </div>
                      </button>
                    )}

                    {postMediaStats && (
                      <div className="flex items-center justify-between text-[11px] text-[#0F4C5C] font-medium px-1">
                        <span>
                          Ready:{' '}
                          {postMediaStats.originalBytes > postMediaStats.compressedBytes
                            ? `${formatBytesShort(postMediaStats.originalBytes)} → ${formatBytesShort(postMediaStats.compressedBytes)}`
                            : formatBytesShort(postMediaStats.compressedBytes)}
                        </span>
                        <button
                          type="button"
                          disabled={Boolean(postBusyStage)}
                          onClick={() =>
                            postDraftKind === 'reel'
                              ? postReelInputRef.current?.click()
                              : postPhotoInputRef.current?.click()
                          }
                          className="font-bold underline cursor-pointer"
                        >
                          Replace
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {postBusyStage && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#0F4C5C] font-semibold">
                      <span>{postBusyStage}</span>
                      <span className="font-mono-num">{postBusyPct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
                      <div
                        className="h-full bg-[#0F4C5C] transition-all"
                        style={{ width: `${postBusyPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {postError && (
                  <p className="text-xs text-rose-600 font-medium">{postError}</p>
                )}

                <button
                  type="button"
                  disabled={Boolean(postBusyStage)}
                  onClick={() => void handlePublishPost()}
                  className="w-full min-h-[44px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold hover:bg-[#0c3e4b] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {postBusyStage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Please wait...</span>
                    </>
                  ) : (
                    <span>
                      {postDraftKind === 'reel' ? 'Publish Reel' : 'Post to Feed'}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* C2. Edit Post Modal */}
      {canPortal &&
        editingPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit feed post"
            onClick={() => !savingEditPost && setEditingPost(null)}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSaveEditedPost(e)}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
            >
              <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111b21]">Edit Post</h3>
                <button
                  type="button"
                  disabled={savingEditPost}
                  onClick={() => setEditingPost(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#54656f]">Post Privacy</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'public', label: 'Public', icon: Globe },
                        { id: 'friends', label: 'Friends Only', icon: Users },
                        { id: 'contacts', label: 'Contacts', icon: UserCheck },
                        { id: 'only_me', label: 'Only Me', icon: Lock },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={`feed-edit-priv-${opt.id}`}
                          type="button"
                          onClick={() => setEditPostPrivacy(opt.id)}
                          className={`min-h-[36px] rounded-full border px-2.5 flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer ${
                            editPostPrivacy === opt.id
                              ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                              : 'border-[#E5E7EB] bg-white text-[#54656f]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <textarea
                  rows={4}
                  maxLength={3000}
                  value={editPostText}
                  onChange={(e) => setEditPostText(e.target.value)}
                  placeholder="Edit caption or post text..."
                  className="w-full rounded-2xl border border-[#D1D5DB] p-3 text-sm text-[#111b21] focus:border-[#0F4C5C] focus:outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={savingEditPost}
                  className="w-full min-h-[44px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-50"
                >
                  {savingEditPost ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* C3. Liked By Modal */}
      {canPortal &&
        likesModalPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Liked by"
            onClick={() => setLikesModalPost(null)}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[75dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111b21]">
                  Liked &amp; Reacted by
                </h3>
                <button
                  type="button"
                  onClick={() => setLikesModalPost(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5F9]">
                {(() => {
                  const seen = new Set<string>();
                  const entries: Array<{
                    userId: string;
                    name: string;
                    avatar?: string;
                    kycVerified?: boolean;
                    reaction: GgReactionType;
                  }> = [];
                  for (const [uid, rx] of Object.entries(
                    likesModalPost.reactionsByUser || {}
                  )) {
                    if (!uid || blockedIds?.has(uid) || seen.has(uid)) continue;
                    seen.add(uid);
                    const p = peersById.get(uid) || hydratedReactorPeers[uid];
                    entries.push({
                      userId: uid,
                      name: uid === myId ? loggedInCustomer.name : p?.name || 'Customer',
                      avatar:
                        uid === myId
                          ? loggedInCustomer.profilePhotoDataUrl
                          : p?.profilePhotoDataUrl,
                      kycVerified:
                        uid === myId ? isMyKycVerified : Boolean(p?.kycVerified),
                      reaction: rx || 'like',
                    });
                  }
                  for (const uid of likesModalPost.likedByIds || []) {
                    if (!uid || blockedIds?.has(uid) || seen.has(uid)) continue;
                    seen.add(uid);
                    const p = peersById.get(uid) || hydratedReactorPeers[uid];
                    entries.push({
                      userId: uid,
                      name: uid === myId ? loggedInCustomer.name : p?.name || 'Customer',
                      avatar:
                        uid === myId
                          ? loggedInCustomer.profilePhotoDataUrl
                          : p?.profilePhotoDataUrl,
                      kycVerified:
                        uid === myId ? isMyKycVerified : Boolean(p?.kycVerified),
                      reaction: 'like',
                    });
                  }
                  if (entries.length === 0) {
                    return (
                      <div className="p-8 text-center text-xs text-[#667781]">
                        No likes or reactions yet.
                      </div>
                    );
                  }
                  return entries.map((item) => {
                    const peerObj =
                      item.userId !== myId
                        ? toPublicSafePeer(
                            peersById.get(item.userId) ||
                              hydratedReactorPeers[item.userId] || {
                                id: item.userId,
                                name: item.name,
                                profilePhotoDataUrl: item.avatar,
                                kycVerified: item.kycVerified,
                              }
                          )
                        : null;
                    return (
                      <button
                        key={`feed-like-${item.userId}`}
                        type="button"
                        disabled={!peerObj}
                        onClick={() => {
                          if (!peerObj) return;
                          setLikesModalPost(null);
                          onInspectPeerProfile(peerObj);
                        }}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] disabled:cursor-default cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <CustomerAvatar
                              photoDataUrl={item.avatar}
                              name={item.name}
                              size={38}
                            />
                            <span className="absolute -bottom-1 -right-1 text-sm leading-none">
                              {FEED_REACTION_BY_ID[item.reaction]?.emoji || '👍'}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">{item.name}</span>
                              {item.kycVerified && <GgVerifiedBlueTick size={12} />}
                            </div>
                            <div className="text-[11px] text-[#667781]">
                              {FEED_REACTION_BY_ID[item.reaction]?.label || 'Liked'}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* D. Post Comments Modal (Replies + Delete) */}
      {canPortal &&
        commentsPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Post comments"
            onClick={() => setCommentsPost(null)}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md h-[78dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111b21]">Comments</h3>
                  <p className="text-[11px] text-[#667781] font-mono-num">
                    {commentsList.length}{' '}
                    {commentsList.length === 1 ? 'comment' : 'comments'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCommentsPost(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                {commentsLoading ? (
                  <div className="py-10 text-center text-xs text-[#667781] flex flex-col items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0F4C5C]" />
                    <span>Loading comments...</span>
                  </div>
                ) : commentsList.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#667781]">
                    No comments yet. Be the first to reply!
                  </div>
                ) : (
                  commentsList
                    .filter((c) => !blockedIds?.has(c.authorId))
                    .map((cmt) => {
                      const meta = resolveAuthorMeta(
                        cmt.authorId,
                        cmt.authorName,
                        cmt.authorAvatar
                      );
                      const isReply = Boolean(cmt.parentCommentId);
                      const canDelete =
                        cmt.authorId === myId || commentsPost.authorId === myId;
                      const showBlueTick =
                        Boolean(cmt.kycVerified) || Boolean(meta.kycVerified);
                      const inspectObj =
                        cmt.authorId !== myId
                          ? toPublicSafePeer(
                              peersById.get(cmt.authorId) || {
                                id: cmt.authorId,
                                name: meta.name,
                                profilePhotoDataUrl: meta.avatar,
                                kycVerified: showBlueTick,
                              }
                            )
                          : null;
                      return (
                        <div
                          key={`cmt-${cmt.id}`}
                          className={`flex items-start gap-2.5 ${isReply ? 'pl-8' : ''}`}
                        >
                          <button
                            type="button"
                            disabled={!inspectObj}
                            onClick={() => {
                              if (!inspectObj) return;
                              setCommentsPost(null);
                              onInspectPeerProfile(inspectObj);
                            }}
                            className="shrink-0 cursor-pointer disabled:cursor-default"
                          >
                            <CustomerAvatar
                              photoDataUrl={meta.avatar}
                              name={meta.name}
                              size={isReply ? 26 : 32}
                            />
                          </button>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="rounded-2xl bg-[#F3F4F6] px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  disabled={!inspectObj}
                                  onClick={() => {
                                    if (!inspectObj) return;
                                    setCommentsPost(null);
                                    onInspectPeerProfile(inspectObj);
                                  }}
                                  className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1 cursor-pointer disabled:cursor-default text-left"
                                >
                                  <span className="truncate">{meta.name}</span>
                                  {showBlueTick && <GgVerifiedBlueTick size={11} />}
                                </button>
                                <span className="text-[10px] text-[#667781] shrink-0">
                                  {formatRelativeTime(cmt.createdAt, nowMs)}
                                </span>
                              </div>
                              {cmt.replyToAuthorName && (
                                <div className="text-[10px] font-semibold text-[#0F4C5C] mt-0.5">
                                  Replying to {cmt.replyToAuthorName}
                                </div>
                              )}
                              <p className="text-xs text-[#111b21] mt-0.5 whitespace-pre-wrap break-words">
                                {cmt.text}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 px-2 text-[11px] font-semibold text-[#667781]">
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyToComment({
                                    id: cmt.parentCommentId || cmt.id,
                                    authorName: meta.name,
                                  })
                                }
                                className="inline-flex items-center gap-1 hover:text-[#0F4C5C] cursor-pointer"
                              >
                                <Reply className="w-3 h-3" />
                                <span>Reply</span>
                              </button>
                              {canDelete &&
                                (confirmDeleteCommentId === cmt.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={deletingCommentId === cmt.id}
                                      onClick={() => void handleDeleteComment(cmt.id)}
                                      className="text-rose-600 font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {deletingCommentId === cmt.id
                                        ? 'Deleting...'
                                        : 'Confirm Delete'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCommentId(null)}
                                      className="cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCommentId(cmt.id)}
                                    className="hover:text-rose-600 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              {replyToComment && (
                <div className="px-4 py-1.5 bg-[#F0FDFA] border-t border-[#CCFBF1] flex items-center justify-between text-[11px] text-[#0F4C5C]">
                  <span className="truncate font-semibold">
                    Replying to {replyToComment.authorName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyToComment(null)}
                    className="font-bold cursor-pointer ml-2"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => void handleSendComment(e)}
                className="shrink-0 p-3 border-t border-[#E5E7EB] bg-white flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                <CustomerAvatar
                  photoDataUrl={loggedInCustomer.profilePhotoDataUrl}
                  name={loggedInCustomer.name}
                  size={32}
                />
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  maxLength={1000}
                  placeholder={
                    replyToComment
                      ? `Reply to ${replyToComment.authorName}...`
                      : 'Write a comment...'
                  }
                  className="flex-1 min-h-[40px] rounded-full border border-[#D1D5DB] bg-[#F8FAFC] px-3.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={commentSending || !commentInput.trim()}
                  aria-label="Send comment"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#0F4C5C] text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  {commentSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* E. Share Post / Reel Modal */}
      {canPortal &&
        sharePost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share post"
            onClick={() => setSharePost(null)}
            className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[78dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111b21]">
                  Share {sharePost.kind === 'reel' ? 'Reel' : 'Post'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSharePost(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 border-b border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => void handleExternalShare(sharePost)}
                  className="w-full min-h-[44px] rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-4 text-xs font-bold text-[#0F4C5C] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share via Device Apps or Copy Link</span>
                </button>
              </div>

              <div className="px-4 pt-3 pb-1 text-[11px] font-bold text-[#667781]">
                Send to a GG MESSAGE Contact
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5F9]">
                {matchedContactsList.filter((p) => !blockedIds?.has(p.id)).length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#667781]">
                    No synced contacts yet. Sync your phone contacts to share in chat.
                  </div>
                ) : (
                  matchedContactsList
                    .filter((p) => !blockedIds?.has(p.id))
                    .map((peer) => (
                      <button
                        key={`share-peer-${peer.id}`}
                        type="button"
                        disabled={sharingToPeerId !== null}
                        onClick={() => void handleSharePostToPeer(peer)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F8FAFC] text-left cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CustomerAvatar
                            photoDataUrl={peer.profilePhotoDataUrl}
                            name={peer.savedContactName || peer.name}
                            size={38}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">
                                {peer.savedContactName || peer.name}
                              </span>
                              {peer.kycVerified && <GgVerifiedBlueTick size={12} />}
                            </div>
                          </div>
                        </div>
                        {sharingToPeerId === peer.id ? (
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
    </div>
  );
};
