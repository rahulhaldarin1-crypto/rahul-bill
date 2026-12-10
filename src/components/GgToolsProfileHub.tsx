import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  Camera,
  Check,
  Clapperboard,
  Copy,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  MoreVertical,
  Phone,
  QrCode,
  ScanLine,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  Client,
  GgFeedComment,
  GgFeedPost,
  GgFeedPostKind,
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
import { CustomerAvatar, ProfilePhotoLightbox } from './CustomerAvatar';
import { GgEmailKycCard } from './GgMessageSettingsAndProfile';

interface GgToolsProfileHubProps {
  customer: Client;
  posts: GgFeedPost[];
  friendsCount: number;
  onClientUpdated?: (updated: Client) => void;
  onOpenQrCard: () => void;
  onOpenQrScanner?: () => void;
  onOpenStoreOrders?: () => void;
  onOpenFriendsTab: () => void;
  onOpenMediaLightbox: (media: {
    url: string;
    type: 'image' | 'video';
    caption?: string;
  }) => void;
  onToast: (message: string) => void;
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
  onClientUpdated,
  onOpenQrCard,
  onOpenQrScanner,
  onOpenStoreOrders,
  onOpenFriendsTab,
  onOpenMediaLightbox,
  onToast,
}) => {
  const myId = customer.id;
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const postPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const postReelInputRef = useRef<HTMLInputElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [personalInfoModalOpen, setPersonalInfoModalOpen] = useState(false);
  const [profileDetailsModalOpen, setProfileDetailsModalOpen] = useState(false);
  const [avatarLightboxOpen, setAvatarLightboxOpen] = useState(false);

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

  // Profile Details drafts
  const [handleDraft, setHandleDraft] = useState(() =>
    deriveDefaultGgHandle(customer)
  );
  const [bioDraft, setBioDraft] = useState(customer.bio || '');
  const [workplaceDraft, setWorkplaceDraft] = useState(customer.workplace || '');
  const [educationDraft, setEducationDraft] = useState(customer.education || '');
  const [hometownDraft, setHometownDraft] = useState(customer.hometown || '');
  const [detailsCityDraft, setDetailsCityDraft] = useState(customer.city || '');

  // User Posts & Reels Hub state
  const [postsTabFilter, setPostsTabFilter] = useState<'all' | 'posts' | 'reels'>(
    'all'
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftKind, setDraftKind] = useState<GgFeedPostKind>('text');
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

  // Interactions on user's posts
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [commentsPost, setCommentsPost] = useState<GgFeedPost | null>(null);
  const [commentsList, setCommentsList] = useState<GgFeedComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentSending, setCommentSending] = useState(false);

  useEffect(() => {
    setNameDraft(customer.name || '');
    setWhatsappDraft(stripPlus91Prefix(customer.whatsapp || customer.mobile || ''));
    setAddressDraft(customer.address || '');
    setCityDraft(customer.city || '');
    setStateDraft(customer.state || '');
    setPinDraft(customer.pinCode || '');
    setHandleDraft(deriveDefaultGgHandle(customer));
    setBioDraft(customer.bio || '');
    setWorkplaceDraft(customer.workplace || '');
    setEducationDraft(customer.education || '');
    setHometownDraft(customer.hometown || '');
    setDetailsCityDraft(customer.city || '');
  }, [customer]);

  useEffect(() => {
    return () => {
      if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
    };
  }, [draftPreviewUrl]);

  useEffect(() => {
    if (!commentsPost) {
      setCommentsList([]);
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

  const ownPosts = useMemo(() => {
    const mine = posts.filter((p) => p.authorId === myId);
    if (postsTabFilter === 'reels') {
      return mine.filter((p) => p.kind === 'reel' || p.mediaType === 'video');
    }
    if (postsTabFilter === 'posts') {
      return mine.filter((p) => p.kind !== 'reel' && p.mediaType !== 'video');
    }
    return mine;
  }, [posts, myId, postsTabFilter]);

  const ownReelsCount = useMemo(
    () =>
      posts.filter(
        (p) => p.authorId === myId && (p.kind === 'reel' || p.mediaType === 'video')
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
    setSavingPersonalInfo(true);
    try {
      const updated = await api.updateCustomerDisplayProfile(myId, {
        name: nameDraft,
        whatsapp: whatsappDraft,
        address: addressDraft,
        city: cityDraft,
        state: stateDraft,
        pinCode: pinDraft,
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
    setSavingProfileDetails(true);
    try {
      const formattedHandle = formatGgHandle(handleDraft, customer.name, myId);
      const updated = await api.updateCustomerDisplayProfile(myId, {
        name: customer.name,
        ggHandle: formattedHandle,
        bio: bioDraft,
        workplace: workplaceDraft,
        education: educationDraft,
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

  const handleToggleLike = async (post: GgFeedPost) => {
    if (likingIds[post.id]) return;
    setLikingIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      await api.toggleGgFeedPostLike(post.id, myId, {
        id: customer.id,
        name: customer.name,
        profilePhotoDataUrl: customer.profilePhotoDataUrl,
      });
    } catch (err) {
      onToast(formatApiError(err, 'Could not update like.'));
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
        },
        clean
      );
      setCommentInput('');
    } catch (err) {
      onToast(formatApiError(err, 'Could not send comment.'));
    } finally {
      setCommentSending(false);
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
    <div className="space-y-4">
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

      {/* 1. FACEBOOK-STYLE PROFILE CARD */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white overflow-visible shadow-2xs">
        {/* Cover Photo Banner */}
        <div className="relative h-36 sm:h-44 rounded-t-2xl overflow-hidden bg-gradient-to-br from-[#0F4C5C] via-[#155E75] to-[#0F172A]">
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
            <div className="w-full h-full flex items-center justify-center text-white/40 text-xs font-semibold tracking-wide">
              GG MESSAGE PROFILE
            </div>
          )}

          {/* Top-right 3-Dot Profile Menu Trigger */}
          <div className="absolute top-2.5 right-2.5 z-20">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Profile options menu"
              aria-expanded={menuOpen}
              className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-xs flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 rounded-2xl border border-[#E5E7EB] bg-white shadow-xl py-1.5 z-20 text-left"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setPersonalInfoModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserCog className="w-4 h-4 text-[#0F4C5C]" />
                    <span>Personal Information</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setProfileDetailsModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-[#111b21] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Briefcase className="w-4 h-4 text-[#0F4C5C]" />
                    <span>Profile Details</span>
                  </button>
                  <div className="my-1 border-t border-[#F1F5F9]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenQrCard();
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-[#0F4C5C]" />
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
                      className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                    >
                      <ScanLine className="w-4 h-4 text-[#0F4C5C]" />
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
                      className="w-full px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Briefcase className="w-4 h-4 text-[#0F4C5C]" />
                      <span>Orders &amp; Bills</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Bottom-right Cover Upload Button */}
          <button
            type="button"
            disabled={coverUploading}
            onClick={() => coverInputRef.current?.click()}
            className="absolute bottom-2.5 right-2.5 min-h-[36px] rounded-xl bg-black/55 hover:bg-black/75 text-white backdrop-blur-xs px-3 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {coverUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            <span>{customer.coverPhotoDataUrl ? 'Edit Cover' : 'Add Cover'}</span>
          </button>
        </div>

        {/* Overlapping Avatar + Profile Summary */}
        <div className="px-4 pb-4">
          <div className="flex items-end justify-between gap-3 -mt-11 mb-3 relative z-10">
            <div className="relative inline-block rounded-full ring-4 ring-white bg-white">
              <CustomerAvatar
                photoDataUrl={customer.profilePhotoDataUrl}
                name={customer.name}
                size={84}
                onClick={() => setAvatarLightboxOpen(true)}
                ariaLabel={`View ${customer.name} profile photo`}
              />
              <button
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0F4C5C] text-white border-2 border-white flex items-center justify-center shadow-sm hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
              >
                {avatarUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 pt-11">
              <button
                type="button"
                onClick={() => setProfileDetailsModalOpen(true)}
                className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-3 text-xs font-bold text-[#111b21] cursor-pointer"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setPersonalInfoModalOpen(true)}
                className="min-h-[38px] rounded-xl bg-[#0F4C5C] hover:bg-[#0c3e4b] px-3 text-xs font-bold text-white cursor-pointer"
              >
                Personal Info
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-lg font-bold text-[#111b21]">{customer.name}</h2>
              {customer.kycVerified && customer.kycEmail && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#047857]">
                  <ShieldCheck className="w-3 h-3" />
                  <span>KYC Verified</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="font-bold text-[#0F4C5C]">{currentHandle}</span>
              {fullPhoneDisplay && (
                <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[#334155]">
                  <Phone className="w-3 h-3 text-[#0F4C5C]" />
                  <span>{fullPhoneDisplay}</span>
                </span>
              )}
            </div>

            {customer.bio && (
              <p className="text-xs text-[#334155] leading-relaxed pt-0.5">
                {customer.bio}
              </p>
            )}

            {/* Intro Metadata */}
            {(customer.workplace || customer.education || customer.city || customer.hometown) && (
              <div className="pt-1.5 space-y-1 text-xs text-[#54656f]">
                {customer.workplace && (
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                    <span>Works at {customer.workplace}</span>
                  </div>
                )}
                {customer.education && (
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                    <span>Studied at {customer.education}</span>
                  </div>
                )}
                {(customer.city || customer.state) && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                    <span>
                      Lives in {[customer.city, customer.state].filter(Boolean).join(', ')}
                    </span>
                  </div>
                )}
                {customer.hometown && (
                  <div className="flex items-center gap-2">
                    <Home className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                    <span>From {customer.hometown}</span>
                  </div>
                )}
              </div>
            )}

            {/* Friends & Posts Count Summary Row */}
            <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] mt-2 text-xs">
              <button
                type="button"
                onClick={onOpenFriendsTab}
                className="inline-flex items-center gap-1.5 font-bold text-[#0F4C5C] hover:underline cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="font-mono-num">{friendsCount}</span>
                <span>{friendsCount === 1 ? 'Friend' : 'Friends'}</span>
              </button>
              <span aria-hidden="true" className="text-[#CBD5E1]">
                ·
              </span>
              <span className="text-[#54656f]">
                <strong className="font-mono-num text-[#111b21]">{ownPostsTotal}</strong>{' '}
                {ownPostsTotal === 1 ? 'Post' : 'Posts'}
              </span>
              {ownReelsCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    ·
                  </span>
                  <span className="text-[#54656f]">
                    <strong className="font-mono-num text-[#111b21]">{ownReelsCount}</strong>{' '}
                    {ownReelsCount === 1 ? 'Reel' : 'Reels'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. KYC EMAIL + OTP VERIFICATION CARD (Direct Tools Access) */}
      <GgEmailKycCard customer={customer} onClientUpdated={onClientUpdated} />

      {/* 3. YOUR POSTS & REELS HUB INSIDE TOOLS */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-3 shadow-2xs">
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
            className="flex-1 min-h-[42px] rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB]/80 px-4 text-left text-xs text-[#667781] cursor-pointer truncate"
          >
            Share a post, photo, or Reel...
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[#F1F5F9] pt-2">
          <button
            type="button"
            onClick={() => openComposer('photo', true)}
            className="min-h-[38px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#111b21] cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-emerald-600" />
            <span>Add Photo Post</span>
          </button>
          <button
            type="button"
            onClick={() => openComposer('reel', true)}
            className="min-h-[38px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#111b21] cursor-pointer"
          >
            <Clapperboard className="w-4 h-4 text-rose-600" />
            <span>Add Reel Video</span>
          </button>
        </div>

        {/* All / Posts / Reels Filter */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F4F6]">
          {(
            [
              { id: 'all', label: `All (${ownPostsTotal})` },
              {
                id: 'posts',
                label: `Posts (${Math.max(0, ownPostsTotal - ownReelsCount)})`,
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
                    ? 'bg-white text-[#0F4C5C] shadow-2xs'
                    : 'text-[#54656f] hover:text-[#111b21]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {ownPosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-1.5">
            <Clapperboard className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <div className="text-xs font-bold text-[#111b21]">
              No {postsTabFilter === 'reels' ? 'Reels' : 'posts'} shared yet
            </div>
            <p className="text-[11px] text-[#667781]">
              Anything you share here also appears in your friends&apos; Feed.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {ownPosts.map((post) => {
              const likedByMe = Array.isArray(post.likedByIds)
                ? post.likedByIds.includes(myId)
                : false;
              const likesCount = Number(post.likesCount ?? post.likedByIds?.length) || 0;
              const commentsCount = Number(post.commentsCount) || 0;
              const sharesCount = Number(post.sharesCount) || 0;

              return (
                <article
                  key={`own-post-${post.id}`}
                  className="rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden"
                >
                  <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CustomerAvatar
                        photoDataUrl={customer.profilePhotoDataUrl}
                        name={customer.name}
                        size={36}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21] truncate">
                          {customer.name}
                        </div>
                        <div className="text-[11px] text-[#667781]">
                          {formatRelativeTime(post.createdAt)} ·{' '}
                          {post.kind === 'reel'
                            ? 'Reel'
                            : post.kind === 'photo'
                              ? 'Photo'
                              : 'Post'}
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
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(post.id)}
                        aria-label="Delete post"
                        className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] text-[#667781] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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

                  {(likesCount > 0 || commentsCount > 0 || sharesCount > 0) && (
                    <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] font-mono-num text-[#667781] border-t border-[#F1F5F9]">
                      <span>
                        {likesCount > 0
                          ? `${likesCount} ${likesCount === 1 ? 'like' : 'likes'}`
                          : ''}
                      </span>
                      <span>
                        {commentsCount > 0
                          ? `${commentsCount} ${commentsCount === 1 ? 'comment' : 'comments'}`
                          : ''}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 border-t border-[#F1F5F9] px-1 py-0.5">
                    <button
                      type="button"
                      disabled={Boolean(likingIds[post.id])}
                      onClick={() => void handleToggleLike(post)}
                      className={`min-h-[40px] rounded-xl hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer ${
                        likedByMe ? 'text-rose-600' : 'text-[#54656f]'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${likedByMe ? 'fill-rose-600 text-rose-600' : ''}`}
                      />
                      <span>{likedByMe ? 'Liked' : 'Like'}</span>
                    </button>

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
                  </div>

                  <button
                    type="submit"
                    disabled={savingPersonalInfo}
                    className="w-full min-h-[42px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold hover:bg-[#0c3e4b] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {savingPersonalInfo ? 'Saving...' : 'Save Personal Information'}
                    </span>
                  </button>
                </form>

                {/* KYC Verification inside Personal Information */}
                <GgEmailKycCard
                  customer={customer}
                  onClientUpdated={onClientUpdated}
                />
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
                      Handle (.top)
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
                      Workplace / Profession
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={workplaceDraft}
                      onChange={(e) => setWorkplaceDraft(e.target.value)}
                      placeholder="Where you work"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Education
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={educationDraft}
                      onChange={(e) => setEducationDraft(e.target.value)}
                      placeholder="School or college"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Hometown
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={hometownDraft}
                      onChange={(e) => setHometownDraft(e.target.value)}
                      placeholder="Where you're from"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfileDetails}
                  className="w-full min-h-[42px] rounded-xl bg-[#0F4C5C] text-white text-xs font-bold hover:bg-[#0c3e4b] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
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

      {/* Own Post Comments Modal */}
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
                  commentsList.map((cmt) => (
                    <div key={`own-cmt-${cmt.id}`} className="flex items-start gap-2.5">
                      <CustomerAvatar
                        photoDataUrl={cmt.authorAvatar}
                        name={cmt.authorName}
                        size={32}
                      />
                      <div className="flex-1 min-w-0 rounded-2xl bg-[#F3F4F6] px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#111b21] truncate">
                            {cmt.authorName}
                          </span>
                          <span className="text-[10px] text-[#667781] shrink-0">
                            {formatRelativeTime(cmt.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-[#111b21] mt-0.5 whitespace-pre-wrap break-words">
                          {cmt.text}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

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
                  placeholder="Write a comment..."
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
    </div>
  );
};
