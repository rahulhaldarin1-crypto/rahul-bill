import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Briefcase,
  Cake,
  Camera,
  Check,
  ChevronRight,
  Clapperboard,
  Clock,
  Copy,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Reply,
  ScanLine,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smile,
  Trash2,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Client,
  CustomerChatPeer,
  GgConnectionRecord,
  GgFeedComment,
  GgFeedPost,
  GgFeedPostKind,
  GgFeedPostPrivacy,
  GgProfileRoleType,
  GgReactionType,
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
import { isInternalCustomerAuthEmail } from '../utils/customerPhoneAuth';
import {
  getOptimizedMediaUrl,
  uploadMediaToCloudinary,
} from '../utils/cloudinary';
import { compressVideoFile } from '../utils/videoCompressor';
import {
  CustomerAvatar,
  GgVerifiedBlueTick,
  ProfilePhotoLightbox,
} from './CustomerAvatar';
import { GgEmailKycCard } from './GgMessageSettingsAndProfile';

const REACTION_CHOICES: Array<{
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

const REACTION_BY_ID: Record<
  GgReactionType,
  { emoji: string; label: string; colorClass: string }
> = {
  like: { emoji: '👍', label: 'Like', colorClass: 'text-[#E14D7C]' },
  love: { emoji: '❤️', label: 'Love', colorClass: 'text-rose-600' },
  haha: { emoji: '😂', label: 'Haha', colorClass: 'text-amber-600' },
  wow: { emoji: '😮', label: 'Wow', colorClass: 'text-amber-600' },
  sad: { emoji: '😢', label: 'Sad', colorClass: 'text-sky-600' },
};

const PRIVACY_LABEL: Record<GgFeedPostPrivacy, string> = {
  public: 'Public',
  friends: 'Friends',
  contacts: 'Contacts',
  only_me: 'Only Me',
};

function stripPhoneFieldsForPublic(peer: CustomerChatPeer): CustomerChatPeer {
  return {
    ...peer,
    fullPhone: undefined,
    normalizedPhone: undefined,
    phoneTail: undefined,
    isSavedContact: false,
  };
}

interface GgToolsProfileHubProps {
  customer: Client;
  posts: GgFeedPost[];
  friendsCount: number;
  peersById?: Map<string, CustomerChatPeer>;
  connections?: GgConnectionRecord[];
  acceptedFriendPeers?: CustomerChatPeer[];
  suggestedContacts?: CustomerChatPeer[];
  demoPendingFriendIds?: Set<string>;
  onCancelDemoFriendRequest?: (peer: CustomerChatPeer) => void;
  busyPeerId?: string | null;
  blockedIds?: Set<string>;
  onClientUpdated?: (updated: Client) => void;
  onBackToChats?: () => void;
  onStartAddStory?: () => void;
  onSendFriendRequest?: (peer: CustomerChatPeer) => void;
  onOpenAppSettings?: () => void;
  onOpenQrCard: () => void;
  onOpenQrScanner?: () => void;
  onOpenStoreOrders?: () => void;
  onOpenFriendsTab: () => void;
  onInspectPeerProfile?: (peer: CustomerChatPeer) => void;
  onRespondFriendRequest?: (
    conn: GgConnectionRecord,
    decision: 'accepted' | 'rejected',
    peer?: CustomerChatPeer
  ) => void;
  onCancelOrRemoveFriend?: (conn: GgConnectionRecord, label?: string) => void;
  onOpenPeerChat?: (peer: CustomerChatPeer) => void;
  onOpenPrivacySettings?: () => void;
  onOpenMediaLightbox: (media: {
    url: string;
    type: 'image' | 'video';
    caption?: string;
  }) => void;
  onToast: (message: string) => void;
  closeOverlaysSignal?: number;
}

function formatBirthdayDisplay(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const parsed = Date.parse(clean);
  if (!Number.isFinite(parsed)) return clean;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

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

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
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

export const GgToolsProfileHub: React.FC<GgToolsProfileHubProps> = ({
  customer,
  posts,
  friendsCount,
  peersById,
  connections = [],
  acceptedFriendPeers = [],
  suggestedContacts = [],
  demoPendingFriendIds,
  onCancelDemoFriendRequest,
  busyPeerId = null,
  blockedIds,
  onClientUpdated,
  onBackToChats,
  onStartAddStory,
  onSendFriendRequest,
  onOpenAppSettings,
  onOpenQrCard,
  onOpenQrScanner,
  onOpenStoreOrders,
  onOpenFriendsTab,
  onInspectPeerProfile,
  onRespondFriendRequest,
  onCancelOrRemoveFriend,
  onOpenPeerChat,
  onOpenPrivacySettings,
  onOpenMediaLightbox,
  onToast,
  closeOverlaysSignal = 0,
}) => {
  const myId = customer.id;
  const isMyKycVerified = Boolean(customer.kycVerified && customer.kycEmail);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const postPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const postReelInputRef = useRef<HTMLInputElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [profileMoreModalOpen, setProfileMoreModalOpen] = useState(false);
  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [profileSearchOpen, setProfileSearchOpen] = useState(false);
  const [profileSearchText, setProfileSearchText] = useState('');
  const [lockLearnMoreOpen, setLockLearnMoreOpen] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);
  const [dismissedSuggestionIds, setDismissedSuggestionIds] = useState<Set<string>>(
    () => new Set()
  );
  const [personalInfoModalOpen, setPersonalInfoModalOpen] = useState(false);
  const [profileDetailsModalOpen, setProfileDetailsModalOpen] = useState(false);
  const [avatarLightboxOpen, setAvatarLightboxOpen] = useState(false);
  const [friendsSubTab, setFriendsSubTab] = useState<'friends' | 'received' | 'sent'>(
    'friends'
  );
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);

  const [coverUploading, setCoverUploading] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [savingPersonalInfo, setSavingPersonalInfo] = useState(false);
  const [savingProfileDetails, setSavingProfileDetails] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Personal Information drafts
  const [nameDraft, setNameDraft] = useState(customer.name || '');
  const [whatsappDraft, setWhatsappDraft] = useState(() =>
    stripPlus91Prefix(customer.whatsapp || customer.mobile || '')
  );
  const [addressDraft, setAddressDraft] = useState(customer.address || '');
  const [cityDraft, setCityDraft] = useState(customer.city || '');
  const [stateDraft, setStateDraft] = useState(customer.state || '');
  const [pinDraft, setPinDraft] = useState(customer.pinCode || '');
  const [birthdayDraft, setBirthdayDraft] = useState(customer.birthday || '');
  const [ageDraft, setAgeDraft] = useState(
    typeof customer.age === 'number' && customer.age > 0 ? String(customer.age) : ''
  );
  const [countryDraft, setCountryDraft] = useState(customer.country || '');
  const [districtDraft, setDistrictDraft] = useState(customer.district || '');

  // Profile Details drafts
  const [handleDraft, setHandleDraft] = useState(() =>
    deriveDefaultGgHandle(customer)
  );
  const [bioDraft, setBioDraft] = useState(customer.bio || '');
  const [roleTypeDraft, setRoleTypeDraft] = useState<GgProfileRoleType | ''>(
    customer.roleType || ''
  );
  const [schoolNameDraft, setSchoolNameDraft] = useState(customer.schoolName || '');
  const [workTitleDraft, setWorkTitleDraft] = useState(customer.workTitle || '');
  const [workplaceDraft, setWorkplaceDraft] = useState(customer.workplace || '');
  const [educationDraft, setEducationDraft] = useState(customer.education || '');
  const [hometownDraft, setHometownDraft] = useState(customer.hometown || '');
  const [detailsCityDraft, setDetailsCityDraft] = useState(customer.city || '');

  // User Posts & Reels Hub state
  const [postsTabFilter, setPostsTabFilter] = useState<'all' | 'photos' | 'reels'>(
    'all'
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftKind, setDraftKind] = useState<GgFeedPostKind>('text');
  const [draftPrivacy, setDraftPrivacy] = useState<GgFeedPostPrivacy>('friends');
  const [draftText, setDraftText] = useState('');
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [draftPreviewUrl, setDraftPreviewUrl] = useState('');
  const [mediaStats, setMediaStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    width?: number;
    height?: number;
    durationSec?: number;
  } | null>(null);
  const [postBusyStage, setPostBusyStage] = useState('');
  const [postBusyPct, setPostBusyPct] = useState(0);
  const [postError, setPostError] = useState('');

  // Edit Post state
  const [editingPost, setEditingPost] = useState<GgFeedPost | null>(null);
  const [editPostText, setEditPostText] = useState('');
  const [editPostPrivacy, setEditPostPrivacy] =
    useState<GgFeedPostPrivacy>('friends');
  const [savingEditPost, setSavingEditPost] = useState(false);

  // Interactions on user's posts
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [reactionTrayPostId, setReactionTrayPostId] = useState<string | null>(null);
  const [likesModalPost, setLikesModalPost] = useState<GgFeedPost | null>(null);
  const [hydratedReactorPeers, setHydratedReactorPeers] = useState<
    Record<string, CustomerChatPeer>
  >({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  useEffect(() => {
    setNameDraft(customer.name || '');
    setWhatsappDraft(stripPlus91Prefix(customer.whatsapp || customer.mobile || ''));
    setAddressDraft(customer.address || '');
    setCityDraft(customer.city || '');
    setStateDraft(customer.state || '');
    setPinDraft(customer.pinCode || '');
    setBirthdayDraft(customer.birthday || '');
    setAgeDraft(
      typeof customer.age === 'number' && customer.age > 0 ? String(customer.age) : ''
    );
    setCountryDraft(customer.country || '');
    setDistrictDraft(customer.district || '');
    setHandleDraft(deriveDefaultGgHandle(customer));
    setBioDraft(customer.bio || '');
    setRoleTypeDraft(customer.roleType || '');
    setSchoolNameDraft(customer.schoolName || '');
    setWorkTitleDraft(customer.workTitle || '');
    setWorkplaceDraft(customer.workplace || '');
    setEducationDraft(customer.education || '');
    setHometownDraft(customer.hometown || '');
    setDetailsCityDraft(customer.city || '');
  }, [customer]);

  useEffect(() => {
    if (!closeOverlaysSignal) return;
    setMenuOpen(false);
    setProfileMoreModalOpen(false);
    setKycModalOpen(false);
    setFriendsModalOpen(false);
    setProfileSearchOpen(false);
    setLockLearnMoreOpen(false);
    setPersonalInfoModalOpen(false);
    setProfileDetailsModalOpen(false);
    setAvatarLightboxOpen(false);
    setComposerOpen(false);
    setEditingPost(null);
    setLikesModalPost(null);
    setCommentsPost(null);
  }, [closeOverlaysSignal]);

  useEffect(() => {
    return () => {
      if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
    };
  }, [draftPreviewUrl]);

  useEffect(() => {
    if (!commentsPost) {
      setCommentsList([]);
      setReplyToComment(null);
      setConfirmDeleteCommentId(null);
      return undefined;
    }
    setCommentsLoading(true);
    const unsub = api.subscribeGgFeedComments(
      commentsPost.id,
      (list) => {
        setCommentsList(list);
        setCommentsLoading(false);
      },
      () => setCommentsLoading(false)
    );
    return () => unsub();
  }, [commentsPost]);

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
        !peersById?.has(id) &&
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
            next[row.id] = stripPhoneFieldsForPublic(row);
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [likesModalPost, myId, blockedIds, peersById, hydratedReactorPeers]);

  const incomingFriendRequests = useMemo(
    () =>
      connections.filter(
        (c) =>
          c.receiverId === myId &&
          c.status === 'pending' &&
          !blockedIds?.has(c.requesterId)
      ),
    [connections, myId, blockedIds]
  );

  const sentFriendRequests = useMemo(
    () =>
      connections.filter(
        (c) =>
          c.requesterId === myId &&
          c.status === 'pending' &&
          !blockedIds?.has(c.receiverId)
      ),
    [connections, myId, blockedIds]
  );

  const acceptedConnectionByPeerId = useMemo(() => {
    const map = new Map<string, GgConnectionRecord>();
    for (const c of connections) {
      if (c.status !== 'accepted') continue;
      const otherId = c.requesterId === myId ? c.receiverId : c.requesterId;
      if (!blockedIds?.has(otherId)) {
        map.set(otherId, c);
      }
    }
    return map;
  }, [connections, myId, blockedIds]);

  const visibleFriendsList = useMemo(() => {
    const out: Array<{ peer: CustomerChatPeer; conn?: GgConnectionRecord }> = [];
    const seen = new Set<string>();
    for (const peer of acceptedFriendPeers) {
      if (peer.id === myId || blockedIds?.has(peer.id) || seen.has(peer.id)) continue;
      seen.add(peer.id);
      out.push({ peer, conn: acceptedConnectionByPeerId.get(peer.id) });
    }
    for (const [peerId, conn] of acceptedConnectionByPeerId.entries()) {
      if (seen.has(peerId) || blockedIds?.has(peerId)) continue;
      seen.add(peerId);
      const fromMap = peersById?.get(peerId);
      const fallbackName =
        conn.requesterId === myId ? conn.receiverName : conn.requesterName;
      const fallbackAvatar =
        conn.requesterId === myId ? conn.receiverAvatar : conn.requesterAvatar;
      out.push({
        peer: fromMap || {
          id: peerId,
          name: fallbackName || 'Friend',
          profilePhotoDataUrl: fallbackAvatar,
        },
        conn,
      });
    }
    return out;
  }, [acceptedFriendPeers, acceptedConnectionByPeerId, peersById, myId, blockedIds]);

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

  const currentHandle = deriveDefaultGgHandle(customer);

  const visibleEmailDisplay = useMemo(() => {
    const raw = String(
      customer.kycEmail || customer.recoveryEmail || customer.email || ''
    ).trim();
    return raw && !isInternalCustomerAuthEmail(raw) ? raw : '';
  }, [customer.kycEmail, customer.recoveryEmail, customer.email]);

  const peopleYouMayKnow = useMemo(() => {
    const connectedOrPendingIds = new Set<string>();
    for (const c of connections) {
      const other = c.requesterId === myId ? c.receiverId : c.requesterId;
      if (other && (c.status === 'accepted' || c.status === 'pending')) {
        connectedOrPendingIds.add(other);
      }
    }
    return suggestedContacts.filter(
      (peer) =>
        Boolean(peer.id) &&
        peer.id !== myId &&
        !blockedIds?.has(peer.id) &&
        !connectedOrPendingIds.has(peer.id) &&
        !dismissedSuggestionIds.has(peer.id)
    );
  }, [suggestedContacts, connections, myId, blockedIds, dismissedSuggestionIds]);

  const ownPosts = useMemo(() => {
    const q = profileSearchText.trim().toLowerCase();
    const mine = posts.filter((p) => {
      if (p.authorId !== myId) return false;
      if (!q) return true;
      return String(p.text || '').toLowerCase().includes(q);
    });
    if (postsTabFilter === 'reels') {
      return mine.filter((p) => p.kind === 'reel' || p.mediaType === 'video');
    }
    if (postsTabFilter === 'photos') {
      return mine.filter((p) => p.kind === 'photo' || p.mediaType === 'image');
    }
    return mine;
  }, [posts, myId, postsTabFilter, profileSearchText]);

  const ownReelsCount = useMemo(
    () =>
      posts.filter(
        (p) => p.authorId === myId && (p.kind === 'reel' || p.mediaType === 'video')
      ).length,
    [posts, myId]
  );

  const ownPhotosCount = useMemo(
    () =>
      posts.filter(
        (p) => p.authorId === myId && (p.kind === 'photo' || p.mediaType === 'image')
      ).length,
    [posts, myId]
  );

  const ownPostsTotal = useMemo(
    () => posts.filter((p) => p.authorId === myId).length,
    [posts, myId]
  );

  const handleCoverSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverUploading(true);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 1280, {
        quality: 0.85,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-cover-${Date.now()}.jpg`
      );
      const record = await uploadMediaToCloudinary(compressedFile, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/customer/covers',
        relatedEntityType: 'customer_avatar',
        relatedEntityId: myId,
        uploadedByUid: myId,
        allowedTypes: ['image'],
      });
      const updated = await api.updateCustomerCoverPhoto(myId, record.secureUrl);
      onClientUpdated?.(updated);
      onToast('Cover photo updated.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not upload cover photo.'));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleRemoveCover = async () => {
    setCoverUploading(true);
    try {
      const updated = await api.updateCustomerCoverPhoto(myId, '');
      onClientUpdated?.(updated);
      onToast('Cover photo removed.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not remove cover photo.'));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploading(true);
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
        relatedEntityId: myId,
        uploadedByUid: myId,
        allowedTypes: ['image'],
      });
      const updated = await api.updateCustomerProfilePhoto(myId, record.secureUrl);
      onClientUpdated?.(updated);
      onToast('Profile photo updated.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not upload profile photo.'));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSavePersonalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPersonalInfo) return;
    let parsedAge: number | null = null;
    if (ageDraft.trim()) {
      const n = Number(ageDraft.trim());
      if (!Number.isInteger(n) || n < 1 || n > 130) {
        onToast('Age must be a whole number between 1 and 130.');
        return;
      }
      parsedAge = n;
    }
    setSavingPersonalInfo(true);
    try {
      const derivedAge = computeAgeFromBirthday(birthdayDraft);
      const updated = await api.updateCustomerDisplayProfile(myId, {
        name: nameDraft,
        whatsapp: whatsappDraft,
        address: addressDraft,
        city: cityDraft,
        state: stateDraft,
        pinCode: pinDraft,
        birthday: birthdayDraft,
        age: parsedAge ?? derivedAge ?? '',
        country: countryDraft,
        district: districtDraft,
      });
      onClientUpdated?.(updated);
      setPersonalInfoModalOpen(false);
      onToast('Personal information saved.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not save personal information.'));
    } finally {
      setSavingPersonalInfo(false);
    }
  };

  const handleSaveProfileDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfileDetails) return;
    let parsedAge: number | null = null;
    if (ageDraft.trim()) {
      const n = Number(ageDraft.trim());
      if (!Number.isInteger(n) || n < 1 || n > 130) {
        onToast('Age must be a whole number between 1 and 130.');
        return;
      }
      parsedAge = n;
    }
    setSavingProfileDetails(true);
    try {
      const formattedHandle = formatGgHandle(handleDraft, customer.name, myId);
      const derivedAge = computeAgeFromBirthday(birthdayDraft);
      const updated = await api.updateCustomerDisplayProfile(myId, {
        name: customer.name,
        ggHandle: formattedHandle,
        bio: bioDraft,
        birthday: birthdayDraft,
        age: parsedAge ?? derivedAge ?? '',
        country: countryDraft,
        district: districtDraft,
        roleType: roleTypeDraft,
        schoolName: roleTypeDraft === 'student' ? schoolNameDraft : '',
        workTitle: roleTypeDraft === 'working' ? workTitleDraft : '',
        workplace:
          roleTypeDraft === 'working' && workTitleDraft.trim()
            ? workTitleDraft
            : workplaceDraft,
        education:
          roleTypeDraft === 'student' && schoolNameDraft.trim()
            ? schoolNameDraft
            : educationDraft,
        hometown: hometownDraft,
        city: detailsCityDraft,
      });
      onClientUpdated?.(updated);
      setProfileDetailsModalOpen(false);
      onToast('Profile details saved.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not save profile details.'));
    } finally {
      setSavingProfileDetails(false);
    }
  };

  const handleToggleProfileLock = async () => {
    if (togglingLock) return;
    setTogglingLock(true);
    try {
      const nextLocked = !customer.profileLocked;
      const updated = await api.updateCustomerDisplayProfile(myId, {
        name: customer.name,
        profileLocked: nextLocked,
      });
      onClientUpdated?.(updated);
      onToast(
        nextLocked
          ? 'Profile locked. Only your friends can view full details.'
          : 'Profile unlocked.'
      );
    } catch (err) {
      onToast(formatApiError(err, 'Could not update profile lock setting.'));
    } finally {
      setTogglingLock(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(myId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      onToast('Could not copy Customer ID.');
    }
  };

  // --- Post & Reel Composer Helpers ---
  const resetComposer = () => {
    if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
    setDraftPreviewUrl('');
    setDraftFile(null);
    setDraftText('');
    setDraftKind('text');
    setDraftPrivacy('friends');
    setMediaStats(null);
    setPostBusyStage('');
    setPostBusyPct(0);
    setPostError('');
  };

  const openComposer = (mode: GgFeedPostKind, triggerPicker = false) => {
    resetComposer();
    setDraftKind(mode);
    setComposerOpen(true);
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
      if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
      setDraftKind('photo');
      setDraftFile(compressedFile);
      setDraftPreviewUrl(URL.createObjectURL(compressedFile));
      setMediaStats({
        originalBytes: file.size,
        compressedBytes: compressedFile.size,
      });
    } catch (err) {
      setPostError(formatApiError(err, 'Could not compress photo.'));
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
      if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
      setDraftKind('reel');
      setDraftFile(compressed.file);
      setDraftPreviewUrl(URL.createObjectURL(compressed.file));
      setMediaStats({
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
    if (draftKind === 'text' && !draftText.trim()) {
      setPostError("Write something on your mind before posting.");
      return;
    }
    if ((draftKind === 'photo' || draftKind === 'reel') && !draftFile) {
      setPostError(
        draftKind === 'reel'
          ? 'Please select a video for your Reel.'
          : 'Please select a photo to upload.'
      );
      return;
    }

    try {
      let mediaUrl: string | undefined;
      let mediaType: 'image' | 'video' | undefined;
      let cloudinaryPublicId: string | undefined;

      if (draftFile && (draftKind === 'photo' || draftKind === 'reel')) {
        const expectedType = draftKind === 'reel' ? 'video' : 'image';
        setPostBusyStage(
          expectedType === 'video' ? 'Uploading Reel video...' : 'Uploading photo...'
        );
        setPostBusyPct(10);
        const record = await uploadMediaToCloudinary(draftFile, {
          role: 'customer',
          appSource: 'glamour-galleria',
          folder:
            draftKind === 'reel'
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

      setPostBusyStage('Publishing...');
      await api.createGgFeedPost({
        author: {
          id: customer.id,
          name: customer.name,
          profilePhotoDataUrl: customer.profilePhotoDataUrl,
        },
        kind: draftKind,
        privacy: draftPrivacy,
        text: draftText.trim(),
        mediaUrl,
        mediaType,
        cloudinaryPublicId,
        mediaWidth: mediaStats?.width,
        mediaHeight: mediaStats?.height,
        mediaBytes: mediaStats?.compressedBytes,
        mediaDurationSec: mediaStats?.durationSec,
      });

      resetComposer();
      setComposerOpen(false);
      onToast(
        draftKind === 'reel' ? 'Reel published to your profile & feed.' : 'Post published.'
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

  const handleSelectReaction = async (
    post: GgFeedPost,
    reaction: GgReactionType | null
  ) => {
    if (likingIds[post.id]) return;
    setReactionTrayPostId(null);
    setLikingIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      await api.setGgFeedPostReaction(
        post.id,
        myId,
        reaction,
        {
          id: customer.id,
          name: customer.name,
          profilePhotoDataUrl: customer.profilePhotoDataUrl,
        }
      );
    } catch (err) {
      onToast(formatApiError(err, 'Could not update reaction.'));
    } finally {
      setLikingIds((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (deletingId) return;
    setDeletingId(postId);
    try {
      await api.deleteGgFeedPost(postId, myId);
      setConfirmDeleteId(null);
      onToast('Post deleted.');
    } catch (err) {
      onToast(formatApiError(err, 'Could not delete post.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentsPost || commentSending) return;
    const clean = commentInput.trim();
    if (!clean) return;
    setCommentSending(true);
    try {
      await api.addGgFeedComment(
        commentsPost.id,
        {
          id: customer.id,
          name: customer.name,
          profilePhotoDataUrl: customer.profilePhotoDataUrl,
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
      onToast(formatApiError(err, 'Could not send comment.'));
    } finally {
      setCommentSending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!commentsPost || deletingCommentId) return;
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

  const handleShareOwnPost = async (post: GgFeedPost) => {
    const shareText = `${customer.name} on GG MESSAGE${post.text ? `: ${post.text}` : ''}`;
    const shareUrl = post.mediaUrl || 'https://message.glamourgalleria.top';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `GG MESSAGE · ${customer.name}`,
          text: shareText,
          url: shareUrl,
        });
        await api.incrementGgFeedPostShare(post.id);
        return;
      } catch {
        // fallback below
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      await api.incrementGgFeedPostShare(post.id);
      onToast('Post link copied to clipboard.');
    } catch {
      onToast('Share is unavailable on this browser.');
    }
  };

  const canPortal = typeof document !== 'undefined';

  return (
    <div className="w-full bg-white pb-2">
      {/* Hidden File Pickers */}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleCoverSelected(e)}
      />
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleAvatarSelected(e)}
      />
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

      {/* STICKY TOP BAR: <- Name [BlueTick] ... Search | 3-dot Menu */}
      <header className="sticky top-0 z-20 px-3 sm:px-4 py-2 bg-white/95 backdrop-blur-xs border-b border-[#F1F5F9] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onBackToChats && (
            <button
              type="button"
              onClick={onBackToChats}
              aria-label="Back to chats"
              className="w-9 h-9 rounded-full hover:bg-[#FFF0F5] flex items-center justify-center text-[#111b21] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-[17px] font-bold text-[#111b21] truncate">
              {customer.name}
            </h1>
            {isMyKycVerified ? (
              <GgVerifiedBlueTick size={16} />
            ) : (
              <span className="rounded-full bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 text-[10px] font-bold text-[#B45309] shrink-0">
                KYC Waiting
              </span>
            )}
          </div>
        </div>

        <div className="relative flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setProfileSearchOpen((v) => !v)}
            aria-label="Search profile"
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              profileSearchOpen || profileSearchText.trim()
                ? 'bg-[#FFE5EF] text-[#E14D7C]'
                : 'hover:bg-[#FFF0F5] text-[#111b21]'
            }`}
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Profile options menu"
            aria-expanded={menuOpen}
            className="w-9 h-9 rounded-full hover:bg-[#FFF0F5] text-[#111b21] flex items-center justify-center cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setMenuOpen(false)}
              />
              <div
                role="menu"
                className="absolute right-0 top-11 w-56 rounded-2xl border border-[#F4D0DC] bg-white shadow-xl py-1.5 z-30 text-left"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setKycModalOpen(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#FFF5F8] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[#1877F2] shrink-0" />
                    <span className="truncate">KYC Verification</span>
                  </span>
                  {isMyKycVerified ? (
                    <GgVerifiedBlueTick size={13} />
                  ) : (
                    <span className="text-[10px] font-bold text-[#B45309] shrink-0">
                      Waiting
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPersonalInfoModalOpen(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                >
                  <UserCog className="w-4 h-4 text-[#EC5A87]" />
                  <span>Personal Information</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setProfileDetailsModalOpen(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                >
                  <Briefcase className="w-4 h-4 text-[#EC5A87]" />
                  <span>Profile Details</span>
                </button>
                {onOpenAppSettings && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAppSettings();
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#EC5A87]" />
                    <span>App Settings</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#FAF0F4]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenQrCard();
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-[#EC5A87]" />
                  <span>My QR Code</span>
                </button>
                {onOpenQrScanner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenQrScanner();
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <ScanLine className="w-4 h-4 text-[#EC5A87]" />
                    <span>Scan QR Code</span>
                  </button>
                )}
                {onOpenStoreOrders && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenStoreOrders();
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#FFF5F8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Briefcase className="w-4 h-4 text-[#EC5A87]" />
                    <span>Orders &amp; Bills</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {(profileSearchOpen || profileSearchText.trim().length > 0) && (
        <div className="bg-white px-3.5 sm:px-5 py-2.5 border-b border-[#F1F5F9]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={profileSearchText}
              onChange={(e) => setProfileSearchText(e.target.value)}
              placeholder="Filter your posts & Reels..."
              className="w-full pl-9 pr-8 py-2 rounded-full border border-[#F2D5E0] bg-[#FFF5F8] text-xs text-[#111b21] focus:outline-none focus:ring-2 focus:ring-[#EC5A87]/35"
            />
            {profileSearchText && (
              <button
                type="button"
                onClick={() => setProfileSearchText('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full hover:bg-[#FCE3EC] text-[#667781] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. FACEBOOK-STYLE FULL-BLEED PROFILE HERO */}
      <section className="bg-white overflow-visible">
        {/* Cover Photo Banner */}
        <div className="relative h-40 sm:h-52 overflow-hidden bg-gradient-to-br from-[#FAD0DF] via-[#EFA8C4] to-[#1E3A5F]">
          {customer.coverPhotoDataUrl ? (
            <button
              type="button"
              onClick={() =>
                onOpenMediaLightbox({
                  url: customer.coverPhotoDataUrl!,
                  type: 'image',
                  caption: `${customer.name} · Cover Photo`,
                })
              }
              className="w-full h-full block cursor-pointer"
            >
              <img
                src={getOptimizedMediaUrl(customer.coverPhotoDataUrl, 'image')}
                alt={`${customer.name} cover`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/75 text-xs font-bold tracking-widest uppercase">
              GG MESSAGE
            </div>
          )}

          {/* Bottom-right Cover Camera Circle */}
          <button
            type="button"
            disabled={coverUploading}
            onClick={() => coverInputRef.current?.click()}
            aria-label={customer.coverPhotoDataUrl ? 'Edit Cover' : 'Add Cover'}
            className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111b21] border border-[#F2D5E0] shadow-md flex items-center justify-center cursor-pointer disabled:opacity-60"
          >
            {coverUploading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#EC5A87]" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Centered Overlapping Avatar + Floating Thought Bubble */}
        <div className="px-4 sm:px-5 pb-4">
          <div className="relative flex flex-col items-center -mt-16 mb-2.5 z-10">
            {/* Floating "What's on your mind?" Bubble */}
            <button
              type="button"
              onClick={() => openComposer('text', false)}
              className="relative mb-1.5 rounded-full bg-white/95 hover:bg-white border border-[#F4D0DC] px-3.5 py-1 text-[11px] font-medium text-[#54656f] shadow-md cursor-pointer transition-transform active:scale-95"
            >
              <span>What&apos;s on your mind?</span>
              <span
                aria-hidden="true"
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-white border-r border-b border-[#F4D0DC] rotate-45"
              />
            </button>

            <div className="relative inline-block rounded-full ring-4 ring-white bg-white shadow-md">
              <CustomerAvatar
                photoDataUrl={customer.profilePhotoDataUrl}
                name={customer.name}
                size={92}
                onClick={() => setAvatarLightboxOpen(true)}
                ariaLabel={`View ${customer.name} profile photo`}
              />
              <button
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#111b21] text-white border-2 border-white flex items-center justify-center shadow-sm hover:bg-[#334155] cursor-pointer disabled:opacity-60"
              >
                {avatarUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Centered Name + Blue Tick + Friends/Location */}
          <div className="text-center space-y-1 mb-3.5">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <h2 className="text-xl font-bold text-[#111b21]">{customer.name}</h2>
              {isMyKycVerified && <GgVerifiedBlueTick size={18} />}
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-[#54656f]">
              <button
                type="button"
                onClick={() => {
                  setFriendsSubTab('friends');
                  setFriendsModalOpen(true);
                }}
                className="font-semibold text-[#111b21] hover:underline cursor-pointer"
              >
                <span className="font-mono-num">
                  {Math.max(friendsCount, visibleFriendsList.length)}
                </span>{' '}
                {Math.max(friendsCount, visibleFriendsList.length) === 1
                  ? 'friend'
                  : 'friends'}
              </button>
              {(customer.city || customer.district) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#54656f]">
                    <MapPin className="w-3 h-3 text-[#EC5A87]" />
                    <span>{customer.city || customer.district}</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px]">
              <span className="font-bold text-[#E14D7C]">{currentHandle}</span>
              {fullPhoneDisplay && (
                <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[#54656f]">
                  <Phone className="w-3 h-3 text-[#EC5A87]" />
                  <span>{fullPhoneDisplay}</span>
                </span>
              )}
            </div>

            {customer.bio && (
              <p className="text-xs text-[#334155] leading-relaxed pt-1 max-w-md mx-auto">
                {customer.bio}
              </p>
            )}
          </div>

          {/* Primary Action Row: + Add to story | Edit profile | ... */}
          <div className="flex items-center gap-2 mb-3.5">
            <button
              type="button"
              onClick={() => {
                if (onStartAddStory) {
                  onStartAddStory();
                } else {
                  openComposer('photo', false);
                }
              }}
              className="flex-1 min-h-[40px] rounded-xl bg-[#EC5A87] hover:bg-[#D94674] text-white px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add to story</span>
            </button>
            <button
              type="button"
              onClick={() => setProfileDetailsModalOpen(true)}
              className="flex-1 min-h-[40px] rounded-xl bg-[#FCE7EF] hover:bg-[#FAD6E4] px-3 text-xs font-bold text-[#111b21] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#111b21]" />
              <span>Edit profile</span>
            </button>
            <button
              type="button"
              onClick={() => setProfileMoreModalOpen(true)}
              aria-label="Profile options and KYC Verification"
              className="min-h-[40px] w-10 rounded-xl bg-[#FCE7EF] hover:bg-[#FAD6E4] text-[#111b21] flex items-center justify-center cursor-pointer shrink-0"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Profile Lock Interactive Banner */}
          <div className="rounded-xl border border-[#F5DCE6] bg-[#FFF8FA] p-3 mb-3.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#111b21] text-white flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#111b21]">
                    {customer.profileLocked
                      ? 'You locked your profile'
                      : 'Lock your profile'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLockLearnMoreOpen((v) => !v)}
                    className="text-[11px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    {lockLearnMoreOpen ? 'Hide details' : 'Learn more'}
                  </button>
                </div>
              </div>
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handleToggleProfileLock()}
                className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50 ${
                  customer.profileLocked
                    ? 'border border-[#F4C4D5] bg-white text-[#C23262] hover:bg-[#FFF0F5]'
                    : 'bg-[#EC5A87] text-white hover:bg-[#D94674]'
                }`}
              >
                {togglingLock
                  ? 'Saving...'
                  : customer.profileLocked
                    ? 'Unlock'
                    : 'Lock'}
              </button>
            </div>
            {lockLearnMoreOpen && (
              <p className="mt-2 pt-2 border-t border-[#F4D8E3] text-[11px] text-[#54656f] leading-relaxed">
                When your profile is locked, only accepted GG MESSAGE friends can view your full profile details and friend-only posts. Phone numbers always remain hidden from strangers.
              </p>
            )}
          </div>

          {/* People You May Know Carousel */}
          {peopleYouMayKnow.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold text-[#111b21]">
                  People you may know
                </h3>
                <button
                  type="button"
                  onClick={onOpenFriendsTab}
                  className="text-[11px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                >
                  See all
                </button>
              </div>
              <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 snap-x">
                {peopleYouMayKnow.slice(0, 12).map((peer) => {
                  const displayName = peer.savedContactName || peer.name;
                  const publicPeer = stripPhoneFieldsForPublic(peer);
                  const isBusy = busyPeerId === peer.id;
                  return (
                    <div
                      key={`pymk-${peer.id}`}
                      className="snap-start shrink-0 w-[144px] rounded-2xl border border-[#F5DCE6] bg-white overflow-hidden shadow-2xs flex flex-col relative"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedSuggestionIds((prev) => {
                            const next = new Set(prev);
                            next.add(peer.id);
                            return next;
                          })
                        }
                        aria-label={`Dismiss ${displayName}`}
                        className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectPeerProfile?.(publicPeer)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="h-[104px] w-full bg-[#FCE9F0] flex items-center justify-center overflow-hidden">
                          {peer.profilePhotoDataUrl ? (
                            <img
                              src={getOptimizedMediaUrl(peer.profilePhotoDataUrl, 'image')}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-2xl font-bold text-[#EC5A87]">
                              {(displayName || 'G').slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="px-2.5 pt-2">
                          <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                            <span className="truncate">{displayName}</span>
                            {peer.kycVerified && <GgVerifiedBlueTick size={12} />}
                          </div>
                          <div className="text-[10px] text-[#667781] truncate mt-0.5">
                            {peer.city || 'Saved contact'}
                          </div>
                        </div>
                      </button>

                      <div className="p-2 mt-auto flex items-center gap-1.5">
                        {demoPendingFriendIds?.has(peer.id) ? (
                          <button
                            type="button"
                            onClick={() => onCancelDemoFriendRequest?.(peer)}
                            className="flex-1 min-w-0 min-h-[32px] rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] text-[#9F2952] text-[11px] font-bold inline-flex items-center justify-center gap-1 px-2 cursor-pointer"
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span className="truncate">Requested</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onSendFriendRequest?.(peer)}
                            className="flex-1 min-w-0 min-h-[32px] rounded-xl bg-[#FCE7EF] hover:bg-[#FAD6E4] text-[#C23262] text-[11px] font-bold inline-flex items-center justify-center gap-1 px-2 cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                            ) : (
                              <UserPlus className="w-3 h-3 shrink-0" />
                            )}
                            <span className="truncate">Add Friend</span>
                          </button>
                        )}
                        {onOpenPeerChat && (
                          <button
                            type="button"
                            onClick={() => onOpenPeerChat(peer)}
                            aria-label={`Message ${displayName}`}
                            title={`Message ${displayName}`}
                            className="w-8 h-8 shrink-0 rounded-xl border border-[#F4D0DC] bg-white hover:bg-[#FFF5F8] text-[#EC5A87] flex items-center justify-center cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* All / Photos / Reels Pill Tabs (Phone 3) */}
          <div className="flex items-center gap-2 mb-3.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'photos', label: `Photos${ownPhotosCount ? ` (${ownPhotosCount})` : ''}` },
                { id: 'reels', label: `Reels${ownReelsCount ? ` (${ownReelsCount})` : ''}` },
              ] as const
            ).map((tab) => {
              const active = postsTabFilter === tab.id;
              return (
                <button
                  key={`hero-filter-${tab.id}`}
                  type="button"
                  onClick={() => setPostsTabFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FCE7EF] text-[#C23262]'
                      : 'bg-white border border-[#F2D5E0] text-[#54656f] hover:bg-[#FFF5F8]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Personal Details Icon Rows (Phone 3) */}
          <div className="space-y-2 text-xs text-[#111b21] mb-4">
            {(customer.district || customer.city || customer.state || customer.country) && (
              <div className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#111b21] shrink-0" />
                <span>
                  {[customer.district, customer.city, customer.state, customer.country]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </div>
            )}
            {(customer.birthday || (typeof customer.age === 'number' && customer.age > 0)) && (
              <div className="flex items-center gap-2.5">
                <Cake className="w-4 h-4 text-[#111b21] shrink-0" />
                <span>
                  {customer.birthday
                    ? `${formatBirthdayDisplay(customer.birthday)}${
                        typeof customer.age === 'number' && customer.age > 0
                          ? ` (Age: ${customer.age})`
                          : ''
                      }`
                    : `Age: ${customer.age}`}
                </span>
              </div>
            )}
            {(customer.roleType === 'student' || customer.schoolName || customer.education) && (
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-4 h-4 text-[#111b21] shrink-0" />
                <span>
                  Student at {customer.schoolName || customer.education || 'School / College'}
                </span>
              </div>
            )}
            {(customer.roleType === 'student' ||
              customer.roleType === 'working' ||
              customer.workTitle ||
              customer.workplace) && (
              <div className="flex items-center gap-2.5">
                <Briefcase className="w-4 h-4 text-[#111b21] shrink-0" />
                <span>
                  {customer.roleType === 'student' && !customer.workTitle
                    ? 'Occupation: Student'
                    : `Occupation: ${customer.workTitle || customer.workplace || 'Working'}`}
                </span>
              </div>
            )}
            {customer.hometown && (
              <div className="flex items-center gap-2.5">
                <Home className="w-4 h-4 text-[#111b21] shrink-0" />
                <span>From {customer.hometown}</span>
              </div>
            )}
            {onOpenPrivacySettings && (
              <button
                type="button"
                onClick={onOpenPrivacySettings}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C23262] hover:underline cursor-pointer pt-0.5"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>
                  Info visibility:{' '}
                  {customer.infoVisibility === 'only_me'
                    ? 'Only Me'
                    : customer.infoVisibility === 'friends'
                      ? 'Friends'
                      : 'Everyone'}
                </span>
              </button>
            )}
          </div>

          {/* 4-Column Friends Preview Grid + "See all" (First Profile View) */}
          <div className="pt-3 border-t border-[#FAF0F4]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => {
                  setFriendsSubTab('friends');
                  setFriendsModalOpen(true);
                }}
                className="text-left hover:opacity-85 cursor-pointer"
              >
                <h3 className="text-sm font-bold text-[#111b21]">Friends</h3>
                <p className="text-[11px] text-[#667781] font-mono-num">
                  {Math.max(friendsCount, visibleFriendsList.length)}{' '}
                  {Math.max(friendsCount, visibleFriendsList.length) === 1
                    ? 'friend'
                    : 'friends'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFriendsSubTab('friends');
                  setFriendsModalOpen(true);
                }}
                className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>

            {visibleFriendsList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#F4D0DC] bg-[#FFF8FA] p-4 text-center text-[11px] text-[#667781]">
                No friends added yet. Tap &ldquo;Add Friend&rdquo; above or sync contacts to grow your Friends grid.
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {visibleFriendsList.slice(0, 4).map(({ peer }) => {
                  const publicPeer = stripPhoneFieldsForPublic(peer);
                  const displayName = peer.savedContactName || peer.name;
                  return (
                    <button
                      key={`grid-friend-${peer.id}`}
                      type="button"
                      onClick={() => onInspectPeerProfile?.(publicPeer)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="aspect-square rounded-xl overflow-hidden bg-[#FCE9F0] border border-[#F5DCE6] flex items-center justify-center">
                        {peer.profilePhotoDataUrl ? (
                          <img
                            src={getOptimizedMediaUrl(peer.profilePhotoDataUrl, 'image')}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <span className="text-base font-bold text-[#EC5A87]">
                            {(displayName || 'F').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-[#111b21] truncate">
                        {displayName}
                      </div>
                      <div className="text-[9.5px] text-[#667781] truncate">
                        {peer.city || 'Friend'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* YOUR POSTS & REELS HUB INSIDE PROFILE */}
      <section className="border-t-8 border-[#F5F2F4] bg-white px-4 sm:px-5 pt-4 pb-2 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111b21]">
              Your Posts &amp; Reels
            </h3>
            <p className="text-[11px] text-[#667781]">
              Create updates from your profile or manage past posts
            </p>
          </div>
        </div>

        {/* Quick Post Composer Bar */}
        <div className="flex items-center gap-2.5">
          <CustomerAvatar
            photoDataUrl={customer.profilePhotoDataUrl}
            name={customer.name}
            size={38}
          />
          <button
            type="button"
            onClick={() => openComposer('text', false)}
            className="flex-1 min-h-[42px] rounded-full border border-[#F2D5E0] bg-[#FAF7F9] hover:bg-[#FFF0F5] px-4 text-left text-xs text-[#667781] cursor-pointer truncate"
          >
            Share a post, photo, or Reel...
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[#FAF0F4] pt-2">
          <button
            type="button"
            onClick={() => openComposer('photo', true)}
            className="min-h-[38px] rounded-xl hover:bg-[#FFF5F8] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#111b21] cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-emerald-600" />
            <span>Add Photo Post</span>
          </button>
          <button
            type="button"
            onClick={() => setPostsTabFilter('reels')}
            className="min-h-[38px] rounded-xl hover:bg-[#FFF5F8] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#111b21] cursor-pointer"
          >
            <Clapperboard className="w-4 h-4 text-[#EC5A87]" />
            <span>Reels (Upcoming)</span>
          </button>
        </div>

        {/* All / Photos / Reels Filter */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FCEEF3]">
          {(
            [
              { id: 'all', label: `All (${ownPostsTotal})` },
              {
                id: 'photos',
                label: `Photos (${ownPhotosCount})`,
              },
              { id: 'reels', label: `Reels (${ownReelsCount})` },
            ] as const
          ).map((tab) => {
            const active = postsTabFilter === tab.id;
            return (
              <button
                key={`tools-posts-${tab.id}`}
                type="button"
                onClick={() => setPostsTabFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#C23262] shadow-2xs'
                    : 'text-[#54656f] hover:text-[#111b21]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {postsTabFilter === 'reels' ? (
          <div className="rounded-2xl border border-[#F4C4D5] bg-gradient-to-br from-[#FFF7FA] via-white to-[#EEF5FF] p-6 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FCE7EF] text-[#EC5A87] flex items-center justify-center mx-auto">
              <Clapperboard className="w-6 h-6" />
            </div>
            <div className="inline-block rounded-full bg-[#1877F2]/10 text-[#1877F2] px-3 py-0.5 text-[11px] font-bold tracking-wide uppercase">
              Upcoming
            </div>
            <div className="text-sm font-bold text-[#111b21]">
              Reels — Upcoming
            </div>
            <p className="text-xs text-[#667781] max-w-xs mx-auto leading-relaxed">
              Short video Reels are coming soon to GG MESSAGE. Stay tuned for music, clips, and creator updates!
            </p>
            <button
              type="button"
              onClick={() => setPostsTabFilter('all')}
              className="mt-1 inline-flex items-center justify-center rounded-xl bg-[#EC5A87] px-4 py-2 text-xs font-bold text-white hover:bg-[#D94674] cursor-pointer"
            >
              Back to Posts
            </button>
          </div>
        ) : ownPosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-1.5">
            <Clapperboard className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <div className="text-xs font-bold text-[#111b21]">
              No posts shared yet
            </div>
            <p className="text-[11px] text-[#667781]">
              Anything you share here also appears in your friends&apos; Feed.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {ownPosts.map((post) => {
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
              const activeReactionMeta = myReaction
                ? REACTION_BY_ID[myReaction]
                : likedByMe
                  ? REACTION_BY_ID.like
                  : null;
              const uniqueEmojis = Array.from(
                new Set(
                  Object.values(post.reactionsByUser || {}).map(
                    (r) => REACTION_BY_ID[r]?.emoji || '👍'
                  )
                )
              ).slice(0, 3);

              return (
                <article
                  key={`own-post-${post.id}`}
                  className="rounded-2xl border border-[#E5E7EB] bg-white overflow-visible"
                >
                  <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CustomerAvatar
                        photoDataUrl={customer.profilePhotoDataUrl}
                        name={customer.name}
                        size={36}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                          <span className="truncate">{customer.name}</span>
                          {isMyKycVerified && <GgVerifiedBlueTick size={12} />}
                        </div>
                        <div className="text-[11px] text-[#667781] flex items-center gap-1 flex-wrap">
                          <span>{formatRelativeTime(post.createdAt)}</span>
                          <span>·</span>
                          <span>
                            {post.kind === 'reel'
                              ? 'Reel'
                              : post.kind === 'photo'
                                ? 'Photo'
                                : 'Post'}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#0F4C5C] font-semibold">
                            {postPrivacy === 'only_me' ? (
                              <Lock className="w-2.5 h-2.5" />
                            ) : postPrivacy === 'friends' ? (
                              <Users className="w-2.5 h-2.5" />
                            ) : postPrivacy === 'contacts' ? (
                              <UserCheck className="w-2.5 h-2.5" />
                            ) : (
                              <Globe className="w-2.5 h-2.5" />
                            )}
                            <span>{PRIVACY_LABEL[postPrivacy]}</span>
                          </span>
                          {post.editedAt && (
                            <span className="text-[10px] text-[#94A3B8]">· Edited</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {confirmDeleteId === post.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={deletingId === post.id}
                          onClick={() => void handleDeletePost(post.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === post.id ? 'Deleting...' : 'Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg border border-[#E5E7EB] text-[11px] font-semibold text-[#54656f] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPost(post);
                            setEditPostText(post.text || '');
                            setEditPostPrivacy(post.privacy || 'contacts');
                          }}
                          aria-label="Edit post"
                          className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] text-[#667781] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(post.id)}
                          aria-label="Delete post"
                          className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] text-[#667781] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {post.text && (
                    <p className="px-3.5 pb-2.5 text-xs sm:text-sm text-[#111b21] whitespace-pre-wrap break-words">
                      {post.text}
                    </p>
                  )}

                  {post.mediaUrl && post.kind === 'photo' && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenMediaLightbox({
                          url: post.mediaUrl!,
                          type: 'image',
                          caption: post.text || customer.name,
                        })
                      }
                      className="block w-full bg-[#F8FAFC] cursor-pointer"
                    >
                      <img
                        src={getOptimizedMediaUrl(post.mediaUrl, 'image')}
                        alt={post.text || customer.name}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[380px] object-cover"
                      />
                    </button>
                  )}

                  {post.mediaUrl &&
                    (post.kind === 'reel' || post.mediaType === 'video') && (
                      <div className="px-3 pb-2">
                        <video
                          src={getOptimizedMediaUrl(post.mediaUrl, 'video')}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-[420px] rounded-xl bg-slate-950 object-contain"
                        />
                      </div>
                    )}

                  {(reactionCount > 0 || commentsCount > 0 || sharesCount > 0) && (
                    <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] font-mono-num text-[#667781] border-t border-[#F1F5F9]">
                      {reactionCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setLikesModalPost(post)}
                          className="inline-flex items-center gap-1 hover:underline text-[#111b21] font-semibold cursor-pointer"
                        >
                          <span>
                            {uniqueEmojis.length > 0 ? uniqueEmojis.join('') : '👍'}
                          </span>
                          <span>
                            {reactionCount}{' '}
                            {reactionCount === 1 ? 'reaction' : 'reactions'}
                          </span>
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => setCommentsPost(post)}
                        className="hover:underline cursor-pointer"
                      >
                        {commentsCount > 0
                          ? `${commentsCount} ${commentsCount === 1 ? 'comment' : 'comments'}`
                          : ''}
                      </button>
                    </div>
                  )}

                  <div className="relative grid grid-cols-3 border-t border-[#F1F5F9] px-1 py-0.5">
                    {reactionTrayPostId === post.id && (
                      <div className="absolute -top-11 left-2 z-20 rounded-full border border-[#E5E7EB] bg-white px-2 py-1 shadow-lg flex items-center gap-1">
                        {REACTION_CHOICES.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => void handleSelectReaction(post, r.id)}
                            title={r.label}
                            className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-base transition-transform hover:scale-125 cursor-pointer"
                          >
                            {r.emoji}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-0.5">
                      <button
                        type="button"
                        disabled={Boolean(likingIds[post.id])}
                        onClick={() =>
                          void handleSelectReaction(post, likedByMe ? null : 'like')
                        }
                        className={`flex-1 min-h-[40px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${
                          activeReactionMeta
                            ? activeReactionMeta.colorClass
                            : 'text-[#54656f]'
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
                        className="w-7 h-9 rounded-lg hover:bg-[#F3F4F6] text-[#667781] flex items-center justify-center cursor-pointer"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCommentsPost(post)}
                      className="min-h-[40px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#54656f] cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Comment</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShareOwnPost(post)}
                      className="min-h-[40px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#54656f] cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Share</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Avatar Lightbox */}
      <ProfilePhotoLightbox
        open={avatarLightboxOpen}
        photoDataUrl={customer.profilePhotoDataUrl}
        name={customer.name}
        subtitle={fullPhoneDisplay || currentHandle}
        onClose={() => setAvatarLightboxOpen(false)}
      />

      {/* Personal Information Modal */}
      {canPortal &&
        personalInfoModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Personal Information"
            onClick={() => setPersonalInfoModalOpen(false)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111b21]">
                    Personal Information
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    Registered contact details, KYC email, and address
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPersonalInfoModalOpen(false)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
                {/* Identity Summary */}
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[#667781]">
                        Registered Mobile Number
                      </div>
                      <div className="font-mono-num font-bold text-[#111b21] mt-0.5">
                        {fullPhoneDisplay || 'Not linked'}
                      </div>
                    </div>
                    <Phone className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                  </div>
                  {visibleEmailDisplay && (
                    <div className="pt-2 border-t border-[#E5E7EB]">
                      <div className="text-[11px] font-semibold text-[#667781]">
                        Email / KYC Email
                      </div>
                      <div className="font-semibold text-[#111b21] mt-0.5 break-all">
                        {visibleEmailDisplay}
                      </div>
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#667781]">
                        Customer ID · Joined{' '}
                        {customer.createdAt
                          ? formatDateDDMMYYYY(customer.createdAt)
                          : 'GG MESSAGE'}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#111b21] truncate">
                        {myId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyId()}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-[11px] font-bold text-[#0F4C5C] cursor-pointer shrink-0"
                    >
                      {copiedId ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline Personal Info Edit Form */}
                <form
                  onSubmit={(e) => void handleSavePersonalInfo(e)}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Full Name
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
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1">
                        Birthday (Optional)
                      </label>
                      <input
                        type="date"
                        value={birthdayDraft}
                        onChange={(e) => setBirthdayDraft(e.target.value)}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                        placeholder="e.g. 24"
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingPersonalInfo}
                    className="w-full min-h-[42px] rounded-xl bg-[#EC5A87] text-white text-xs font-bold hover:bg-[#D94674] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {savingPersonalInfo ? 'Saving...' : 'Save Personal Information'}
                    </span>
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setPersonalInfoModalOpen(false);
                    setKycModalOpen(true);
                  }}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] hover:bg-[#FFF5F8] px-3.5 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[#111b21] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#1877F2]" />
                    <span>KYC Verification &amp; Blue Tick</span>
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {isMyKycVerified ? 'Verified' : 'Manage'}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Profile Details Modal (Bio, Workplace, Education, Hometown, Handle) */}
      {canPortal &&
        profileDetailsModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Profile Details"
            onClick={() => setProfileDetailsModalOpen(false)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111b21]">
                    Profile Details
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    Customize your bio, handle, workplace, education, and hometown
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileDetailsModalOpen(false)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleSaveProfileDetails(e)}
                className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5"
              >
                {/* Cover & Avatar Quick Controls */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <button
                    type="button"
                    disabled={coverUploading}
                    onClick={() => coverInputRef.current?.click()}
                    className="min-h-[36px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-[11px] font-bold text-[#0F4C5C] cursor-pointer"
                  >
                    {customer.coverPhotoDataUrl ? 'Change Cover Photo' : 'Add Cover Photo'}
                  </button>
                  {customer.coverPhotoDataUrl && (
                    <button
                      type="button"
                      disabled={coverUploading}
                      onClick={() => void handleRemoveCover()}
                      className="min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-700 cursor-pointer"
                    >
                      Remove Cover
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={avatarUploading}
                    onClick={() => avatarInputRef.current?.click()}
                    className="min-h-[36px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-[11px] font-bold text-[#111b21] cursor-pointer"
                  >
                    Change Profile Photo
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Bio / About
                  </label>
                  <textarea
                    rows={3}
                    maxLength={400}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    placeholder="Write a short bio about yourself..."
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Handle (.gg)
                    </label>
                    <input
                      type="text"
                      value={handleDraft}
                      onChange={(e) => setHandleDraft(e.target.value)}
                      onBlur={() =>
                        setHandleDraft(
                          formatGgHandle(handleDraft, customer.name, myId)
                        )
                      }
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F4C5C] focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Current City
                    </label>
                    <input
                      type="text"
                      value={detailsCityDraft}
                      onChange={(e) => setDetailsCityDraft(e.target.value)}
                      placeholder="e.g. Kolkata"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Birthday (Optional)
                    </label>
                    <input
                      type="date"
                      value={birthdayDraft}
                      onChange={(e) => setBirthdayDraft(e.target.value)}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                      placeholder="e.g. 24"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Hometown
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={hometownDraft}
                      onChange={(e) => setHometownDraft(e.target.value)}
                      placeholder="Where you're from"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
                    />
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
                          className={`min-h-[38px] rounded-xl border px-2 text-xs font-bold cursor-pointer ${
                            roleTypeDraft === opt.id
                              ? 'border-[#EC5A87] bg-[#FFF4F8] text-[#C23262]'
                              : 'border-[#E5E7EB] bg-white text-[#54656f]'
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
                        maxLength={120}
                        value={schoolNameDraft}
                        onChange={(e) => setSchoolNameDraft(e.target.value)}
                        placeholder="School, college, or university"
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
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
                        maxLength={120}
                        value={workTitleDraft}
                        onChange={(e) => setWorkTitleDraft(e.target.value)}
                        placeholder="Job title or company"
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingProfileDetails}
                  className="w-full min-h-[42px] rounded-xl bg-[#EC5A87] text-white text-xs font-bold hover:bg-[#D94674] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {savingProfileDetails ? 'Saving...' : 'Save Profile Details'}
                  </span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Post / Reel Composer Modal */}
      {canPortal &&
        composerOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create post"
            onClick={() => {
              if (!postBusyStage) {
                resetComposer();
                setComposerOpen(false);
              }
            }}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
            >
              <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111b21]">
                  {draftKind === 'reel'
                    ? 'Create Reel Video'
                    : draftKind === 'photo'
                      ? 'Create Photo Post'
                      : 'Create Post'}
                </h3>
                <button
                  type="button"
                  disabled={Boolean(postBusyStage)}
                  onClick={() => {
                    resetComposer();
                    setComposerOpen(false);
                  }}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3F4F6] p-1">
                  {(
                    [
                      { id: 'text', label: 'Text' },
                      { id: 'photo', label: 'Photo' },
                      { id: 'reel', label: 'Reel Video' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={`tools-mode-${m.id}`}
                      type="button"
                      disabled={Boolean(postBusyStage)}
                      onClick={() => {
                        setDraftKind(m.id);
                        if (m.id === 'text') {
                          if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
                          setDraftPreviewUrl('');
                          setDraftFile(null);
                          setMediaStats(null);
                        }
                      }}
                      className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        draftKind === m.id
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
                          key={`tools-priv-${opt.id}`}
                          type="button"
                          disabled={Boolean(postBusyStage)}
                          onClick={() => setDraftPrivacy(opt.id)}
                          className={`min-h-[36px] rounded-full border px-2.5 flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer ${
                            draftPrivacy === opt.id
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
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  maxLength={3000}
                  placeholder={`What's on your mind, ${(customer.name || 'Friend').split(' ')[0]}?`}
                  className="w-full rounded-2xl border border-[#D1D5DB] p-3 text-sm text-[#111b21] focus:border-[#0F4C5C] focus:outline-none resize-none"
                />

                {draftKind !== 'text' && (
                  <div className="space-y-2">
                    {draftPreviewUrl ? (
                      <div className="rounded-2xl overflow-hidden bg-slate-950 max-h-[260px] flex items-center justify-center">
                        {draftKind === 'reel' ? (
                          <video
                            src={draftPreviewUrl}
                            controls
                            playsInline
                            className="max-h-[260px] w-full object-contain"
                          />
                        ) : (
                          <img
                            src={draftPreviewUrl}
                            alt="Post preview"
                            className="max-h-[260px] w-full object-contain"
                          />
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(postBusyStage)}
                        onClick={() =>
                          draftKind === 'reel'
                            ? postReelInputRef.current?.click()
                            : postPhotoInputRef.current?.click()
                        }
                        className="w-full rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#0F4C5C] bg-[#F8FAFC] p-5 text-center space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#111b21]">
                          {draftKind === 'reel'
                            ? 'Select Reels video (up to 60s)'
                            : 'Select a photo from device'}
                        </div>
                        <div className="text-[11px] text-[#667781]">
                          {draftKind === 'reel'
                            ? 'Compresses automatically before upload'
                            : 'Compresses to ~80–100KB automatically'}
                        </div>
                      </button>
                    )}

                    {mediaStats && (
                      <div className="flex items-center justify-between text-[11px] text-[#0F4C5C] font-medium px-1">
                        <span>
                          Ready:{' '}
                          {mediaStats.originalBytes > mediaStats.compressedBytes
                            ? `${formatBytesShort(mediaStats.originalBytes)} → ${formatBytesShort(mediaStats.compressedBytes)}`
                            : formatBytesShort(mediaStats.compressedBytes)}
                        </span>
                        <button
                          type="button"
                          disabled={Boolean(postBusyStage)}
                          onClick={() =>
                            draftKind === 'reel'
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
                      {draftKind === 'reel' ? 'Publish Reel' : 'Publish Post'}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Edit Post Modal */}
      {canPortal &&
        editingPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit post"
            onClick={() => !savingEditPost && setEditingPost(null)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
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
                          key={`edit-priv-${opt.id}`}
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

      {/* Liked By Modal */}
      {canPortal &&
        likesModalPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Liked by"
            onClick={() => setLikesModalPost(null)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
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
                    const p = peersById?.get(uid) || hydratedReactorPeers[uid];
                    entries.push({
                      userId: uid,
                      name: uid === myId ? customer.name : p?.name || 'Customer',
                      avatar:
                        uid === myId
                          ? customer.profilePhotoDataUrl
                          : p?.profilePhotoDataUrl,
                      kycVerified:
                        uid === myId ? isMyKycVerified : Boolean(p?.kycVerified),
                      reaction: rx || 'like',
                    });
                  }
                  for (const uid of likesModalPost.likedByIds || []) {
                    if (!uid || blockedIds?.has(uid) || seen.has(uid)) continue;
                    seen.add(uid);
                    const p = peersById?.get(uid) || hydratedReactorPeers[uid];
                    entries.push({
                      userId: uid,
                      name: uid === myId ? customer.name : p?.name || 'Customer',
                      avatar:
                        uid === myId ? customer.profilePhotoDataUrl : p?.profilePhotoDataUrl,
                      kycVerified: uid === myId ? isMyKycVerified : Boolean(p?.kycVerified),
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
                        ? stripPhoneFieldsForPublic(
                            peersById?.get(item.userId) ||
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
                        key={`tools-like-${item.userId}`}
                        type="button"
                        disabled={!peerObj}
                        onClick={() => {
                          if (!peerObj) return;
                          setLikesModalPost(null);
                          onInspectPeerProfile?.(peerObj);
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
                              {REACTION_BY_ID[item.reaction]?.emoji || '👍'}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                              <span className="truncate">{item.name}</span>
                              {item.kycVerified && <GgVerifiedBlueTick size={12} />}
                            </div>
                            <div className="text-[11px] text-[#667781]">
                              {REACTION_BY_ID[item.reaction]?.label || 'Liked'}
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

      {/* Own Post Comments Modal (Replies + Delete) */}
      {canPortal &&
        commentsPost &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Post comments"
            onClick={() => setCommentsPost(null)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md h-[76dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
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
                    No comments yet.
                  </div>
                ) : (
                  commentsList
                    .filter((c) => !blockedIds?.has(c.authorId))
                    .map((cmt) => {
                      const isReply = Boolean(cmt.parentCommentId);
                      const canDelete = cmt.authorId === myId || commentsPost.authorId === myId;
                      const showBlueTick =
                        Boolean(cmt.kycVerified) ||
                        (cmt.authorId === myId && isMyKycVerified) ||
                        Boolean(peersById?.get(cmt.authorId)?.kycVerified);
                      const inspectObj =
                        cmt.authorId !== myId
                          ? stripPhoneFieldsForPublic(
                              peersById?.get(cmt.authorId) || {
                                id: cmt.authorId,
                                name: cmt.authorName,
                                profilePhotoDataUrl: cmt.authorAvatar,
                                kycVerified: showBlueTick,
                              }
                            )
                          : null;
                      return (
                        <div
                          key={`own-cmt-${cmt.id}`}
                          className={`flex items-start gap-2.5 ${isReply ? 'pl-8' : ''}`}
                        >
                          <button
                            type="button"
                            disabled={!inspectObj}
                            onClick={() => {
                              if (!inspectObj) return;
                              setCommentsPost(null);
                              onInspectPeerProfile?.(inspectObj);
                            }}
                            className="shrink-0 cursor-pointer disabled:cursor-default"
                          >
                            <CustomerAvatar
                              photoDataUrl={cmt.authorAvatar}
                              name={cmt.authorName}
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
                                    onInspectPeerProfile?.(inspectObj);
                                  }}
                                  className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1 cursor-pointer disabled:cursor-default text-left"
                                >
                                  <span className="truncate">{cmt.authorName}</span>
                                  {showBlueTick && <GgVerifiedBlueTick size={11} />}
                                </button>
                                <span className="text-[10px] text-[#667781] shrink-0">
                                  {formatRelativeTime(cmt.createdAt)}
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
                                    authorName: cmt.authorName,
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
                  photoDataUrl={customer.profilePhotoDataUrl}
                  name={customer.name}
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

      {/* Profile ... Action Menu Modal (Contains KYC Verification + Profile Options) */}
      {canPortal &&
        profileMoreModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Profile menu"
            onClick={() => setProfileMoreModalOpen(false)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[85dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111b21]">
                    Profile Options
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    KYC verification, personal details, and account tools
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileMoreModalOpen(false)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMoreModalOpen(false);
                    setKycModalOpen(true);
                  }}
                  className="w-full rounded-2xl border border-[#DBEAFE] bg-[#F8FBFF] hover:bg-[#EFF6FF] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-[#EFF6FF] text-[#1877F2] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#111b21] flex items-center gap-1.5">
                        <span>KYC Verification</span>
                        {isMyKycVerified && <GgVerifiedBlueTick size={14} />}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        {isMyKycVerified
                          ? visibleEmailDisplay || 'Blue Tick verified & 2-step protected'
                          : 'Verify your Gmail to unlock Blue Tick badge'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                      isMyKycVerified
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'bg-[#FEF3C7] text-[#B45309]'
                    }`}
                  >
                    {isMyKycVerified ? 'Verified' : 'Verify'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileMoreModalOpen(false);
                    setPersonalInfoModalOpen(true);
                  }}
                  className="w-full rounded-2xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center shrink-0">
                      <UserCog className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111b21]">
                        Personal Information
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        Phone, address, birthday, and customer ID
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileMoreModalOpen(false);
                    setProfileDetailsModalOpen(true);
                  }}
                  className="w-full rounded-2xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center shrink-0">
                      <Pencil className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111b21]">
                        Profile Details
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        Bio, handle, school, work &amp; location
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileMoreModalOpen(false);
                    setFriendsSubTab('friends');
                    setFriendsModalOpen(true);
                  }}
                  className="w-full rounded-2xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111b21]">
                        Friends &amp; Friend Requests
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        {visibleFriendsList.length} friends · {incomingFriendRequests.length} received · {sentFriendRequests.length} sent
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </button>

                {onOpenPrivacySettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMoreModalOpen(false);
                      onOpenPrivacySettings();
                    }}
                    className="w-full rounded-2xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center shrink-0">
                        <Shield className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21]">
                          Privacy &amp; Visibility
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          Control who can view your profile info
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </button>
                )}

                {onOpenAppSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMoreModalOpen(false);
                      onOpenAppSettings();
                    }}
                    className="w-full rounded-2xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-[#FFF0F5] text-[#EC5A87] flex items-center justify-center shrink-0">
                        <Settings className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21]">
                          App Settings
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          Chats, notifications, and account preferences
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMoreModalOpen(false);
                      onOpenQrCard();
                    }}
                    className="min-h-[42px] rounded-xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] px-3 text-xs font-semibold text-[#334155] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-[#EC5A87]" />
                    <span>My QR Code</span>
                  </button>
                  {onOpenQrScanner && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMoreModalOpen(false);
                        onOpenQrScanner();
                      }}
                      className="min-h-[42px] rounded-xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] px-3 text-xs font-semibold text-[#334155] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ScanLine className="w-4 h-4 text-[#EC5A87]" />
                      <span>Scan QR</span>
                    </button>
                  )}
                </div>

                {onOpenStoreOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMoreModalOpen(false);
                      onOpenStoreOrders();
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[#F3E4EC] bg-white hover:bg-[#FFF5F8] px-3.5 text-xs font-semibold text-[#334155] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Briefcase className="w-4 h-4 text-[#EC5A87]" />
                    <span>Orders &amp; Bills</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* KYC Verification Modal (Opened from ... Menu) */}
      {canPortal &&
        kycModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="KYC Verification"
            onClick={() => setKycModalOpen(false)}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111b21]">
                    KYC Verification
                  </h3>
                  <p className="text-[11px] text-[#667781]">
                    Verify your email for Blue Tick &amp; 2-step login protection
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKycModalOpen(false)}
                  className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <GgEmailKycCard
                  customer={customer}
                  onClientUpdated={onClientUpdated}
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Full Friends & Friend Requests Modal (Opened via Friends / "See all") */}
      {canPortal &&
        friendsModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All friends and requests"
            onClick={() => {
              setFriendsModalOpen(false);
              setConfirmUnfriendId(null);
            }}
            className="fixed inset-0 z-[10012] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[86dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#111b21]">Friends</h3>
                  <p className="text-[11px] text-[#667781]">
                    {visibleFriendsList.length}{' '}
                    {visibleFriendsList.length === 1 ? 'friend' : 'friends'}
                    {incomingFriendRequests.length > 0
                      ? ` · ${incomingFriendRequests.length} incoming`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setFriendsModalOpen(false);
                      onOpenFriendsTab();
                    }}
                    className="min-h-[34px] rounded-xl border border-[#F4C4D5] bg-[#FFF4F8] hover:bg-[#FFE5EF] px-2.5 text-[11px] font-bold text-[#C23262] cursor-pointer"
                  >
                    Find Friends
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFriendsModalOpen(false);
                      setConfirmUnfriendId(null);
                    }}
                    className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="shrink-0 px-4 pt-3 pb-2 border-b border-[#FAF0F4]">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FCEEF3]">
                  {(
                    [
                      {
                        id: 'friends',
                        label: `Friends (${visibleFriendsList.length})`,
                      },
                      {
                        id: 'received',
                        label: `Received (${incomingFriendRequests.length})`,
                      },
                      {
                        id: 'sent',
                        label: `Sent (${sentFriendRequests.length})`,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={`modal-tab-${t.id}`}
                      type="button"
                      onClick={() => {
                        setFriendsSubTab(t.id);
                        setConfirmUnfriendId(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        friendsSubTab === t.id
                          ? 'bg-white text-[#C23262] shadow-2xs'
                          : 'text-[#54656f] hover:text-[#111b21]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {friendsSubTab === 'friends' && (
                  visibleFriendsList.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#F4D0DC] bg-[#FFF8FA] p-6 text-center space-y-1.5">
                      <Users className="w-7 h-7 text-[#D98BA6] mx-auto" />
                      <div className="text-xs font-bold text-[#111b21]">
                        No friends yet
                      </div>
                      <p className="text-[11px] text-[#667781]">
                        Send or accept Friend Requests from Feed or search to see friends here.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#FAF0F4] rounded-xl border border-[#F5DCE6] overflow-hidden">
                      {visibleFriendsList.map(({ peer, conn }) => {
                        const publicPeer = stripPhoneFieldsForPublic(peer);
                        const busy = busyPeerId === peer.id;
                        const confirming = confirmUnfriendId === peer.id;
                        return (
                          <div
                            key={`modal-friend-${peer.id}`}
                            className="px-3 py-2.5 bg-white flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFriendsModalOpen(false);
                                onInspectPeerProfile?.(publicPeer);
                              }}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <CustomerAvatar
                                photoDataUrl={peer.profilePhotoDataUrl}
                                name={peer.name}
                                size={42}
                                showOnlineDot={Boolean(peer.isOnline)}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                                  <span className="truncate">{peer.name}</span>
                                  {peer.kycVerified && <GgVerifiedBlueTick size={13} />}
                                </div>
                                <div className="text-[11px] text-[#667781] truncate">
                                  {[
                                    peer.ggHandle ||
                                      deriveDefaultGgHandle({
                                        id: peer.id,
                                        name: peer.name,
                                      }),
                                    peer.city,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!confirming ? (
                                <>
                                  {onOpenPeerChat && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFriendsModalOpen(false);
                                        onOpenPeerChat(peer);
                                      }}
                                      className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#EC5A87] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#D94674] cursor-pointer"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      <span>Message</span>
                                    </button>
                                  )}
                                  {conn && onCancelOrRemoveFriend && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setConfirmUnfriendId(peer.id)}
                                      aria-label={`Unfriend ${peer.name}`}
                                      className="min-h-[36px] rounded-xl border border-[#F4D0DC] bg-[#FFF8FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#54656f] hover:text-[#BE123C] hover:border-[#FECDD3] cursor-pointer disabled:opacity-50"
                                    >
                                      <UserMinus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      if (conn && onCancelOrRemoveFriend) {
                                        onCancelOrRemoveFriend(conn, peer.name);
                                      }
                                      setConfirmUnfriendId(null);
                                    }}
                                    className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                  >
                                    Unfriend
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmUnfriendId(null)}
                                    className="min-h-[34px] rounded-lg border border-[#E5E7EB] px-2 text-[11px] font-semibold text-[#54656f] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}

                {friendsSubTab === 'received' && (
                  incomingFriendRequests.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#F4D0DC] bg-[#FFF8FA] p-6 text-center space-y-1">
                      <UserPlus className="w-6 h-6 text-[#D98BA6] mx-auto" />
                      <div className="text-xs font-bold text-[#111b21]">
                        No pending received requests
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#FAF0F4] rounded-xl border border-[#F5DCE6] overflow-hidden">
                      {incomingFriendRequests.map((req) => {
                        const knownPeer = peersById?.get(req.requesterId);
                        const peer: CustomerChatPeer = stripPhoneFieldsForPublic(
                          knownPeer || {
                            id: req.requesterId,
                            name: req.requesterName,
                            profilePhotoDataUrl: req.requesterAvatar,
                          }
                        );
                        const busy = busyPeerId === req.requesterId;
                        return (
                          <div
                            key={`modal-recv-${req.id}`}
                            className="px-3 py-2.5 bg-white flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFriendsModalOpen(false);
                                onInspectPeerProfile?.(peer);
                              }}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <CustomerAvatar
                                photoDataUrl={peer.profilePhotoDataUrl}
                                name={peer.name}
                                size={38}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                                  <span className="truncate">{peer.name}</span>
                                  {peer.kycVerified && <GgVerifiedBlueTick size={12} />}
                                </div>
                                <div className="text-[11px] text-[#667781] truncate">
                                  Sent you a friend request
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  onRespondFriendRequest?.(
                                    req,
                                    'accepted',
                                    knownPeer || peer
                                  )
                                }
                                className="min-h-[36px] rounded-xl bg-[#EC5A87] px-3 text-[11px] font-bold text-white hover:bg-[#D94674] cursor-pointer disabled:opacity-50"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onRespondFriendRequest?.(req, 'rejected')}
                                className="min-h-[36px] rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-2.5 text-[11px] font-bold text-[#BE123C] cursor-pointer disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}

                {friendsSubTab === 'sent' && (
                  sentFriendRequests.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#F4D0DC] bg-[#FFF8FA] p-6 text-center space-y-1">
                      <Clock className="w-6 h-6 text-[#D98BA6] mx-auto" />
                      <div className="text-xs font-bold text-[#111b21]">
                        No sent requests waiting
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#FAF0F4] rounded-xl border border-[#F5DCE6] overflow-hidden">
                      {sentFriendRequests.map((req) => {
                        const knownPeer = peersById?.get(req.receiverId);
                        const peer: CustomerChatPeer = stripPhoneFieldsForPublic(
                          knownPeer || {
                            id: req.receiverId,
                            name: req.receiverName,
                            profilePhotoDataUrl: req.receiverAvatar,
                          }
                        );
                        const busy = busyPeerId === req.receiverId;
                        return (
                          <div
                            key={`modal-sent-${req.id}`}
                            className="px-3 py-2.5 bg-white flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFriendsModalOpen(false);
                                onInspectPeerProfile?.(peer);
                              }}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <CustomerAvatar
                                photoDataUrl={peer.profilePhotoDataUrl}
                                name={peer.name}
                                size={38}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                                  <span className="truncate">{peer.name}</span>
                                  {peer.kycVerified && <GgVerifiedBlueTick size={12} />}
                                </div>
                                <div className="text-[11px] text-[#667781] truncate">
                                  Request pending
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onCancelOrRemoveFriend?.(req, peer.name)}
                              className="min-h-[36px] rounded-xl border border-[#F4D0DC] bg-[#FFF8FA] px-3 text-[11px] font-bold text-[#54656f] hover:text-[#BE123C] cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              Cancel Request
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
