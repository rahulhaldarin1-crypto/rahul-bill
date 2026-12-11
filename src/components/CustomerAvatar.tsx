import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { User, X } from 'lucide-react';
import { getOptimizedMediaUrl } from '../utils/cloudinary';

interface CustomerAvatarProps {
  photoDataUrl?: string;
  name?: string;
  size?: number;
  className?: string;
  showOnlineDot?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}

export const CustomerAvatar: React.FC<CustomerAvatarProps> = ({
  photoDataUrl,
  name = '',
  size = 44,
  className = '',
  showOnlineDot = false,
  onClick,
  ariaLabel,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const resolvedUrl = getOptimizedMediaUrl(photoDataUrl, 'image');

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const showImg = Boolean(resolvedUrl && !imgFailed);

  const circleNode = (
    <div
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
      className={`rounded-full overflow-hidden max-w-full border border-[#E6D9EE] bg-gradient-to-br from-[#FCE7F3] to-[#EDE9FE] flex items-center justify-center shrink-0 text-[#6D28D9] font-bold select-none ${
        showOnlineDot || onClick ? '' : className
      }`}
    >
      {showImg ? (
        <img
          src={resolvedUrl}
          alt={name || 'Customer avatar'}
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full max-w-full object-cover block"
        />
      ) : initials ? (
        <span style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}>
          {initials}
        </span>
      ) : (
        <User
          style={{
            width: Math.round(size * 0.48),
            height: Math.round(size * 0.48),
          }}
        />
      )}
    </div>
  );

  const wrappedNode = showOnlineDot ? (
    <div className={`relative inline-flex shrink-0 ${onClick ? '' : className}`}>
      {circleNode}
      <span
        aria-label="Active now"
        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#22C55E] ring-2 ring-white pointer-events-none"
      />
    </div>
  ) : (
    circleNode
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `View ${name || 'profile'} photo`}
        title={`View ${name || 'profile'} photo`}
        className={`relative inline-flex shrink-0 rounded-full cursor-pointer transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] ${className}`}
      >
        {wrappedNode}
      </button>
    );
  }

  return wrappedNode;
};

interface ProfilePhotoLightboxProps {
  open: boolean;
  photoDataUrl?: string;
  name?: string;
  subtitle?: string;
  onClose: () => void;
}

export const ProfilePhotoLightbox: React.FC<ProfilePhotoLightboxProps> = ({
  open,
  photoDataUrl,
  name = '',
  subtitle,
  onClose,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = getOptimizedMediaUrl(photoDataUrl, 'image');

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const showImg = Boolean(resolvedUrl && !imgFailed);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name || 'Profile'} photo preview`}
      onClick={onClose}
      className="fixed inset-0 z-[10025] bg-black/92 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg flex items-center justify-between gap-3 mb-4 text-white"
      >
        <div className="min-w-0">
          <div className="text-sm sm:text-base font-bold truncate">
            {name || 'Profile Photo'}
          </div>
          {subtitle && (
            <div className="text-xs font-mono-num text-white/75 truncate">
              {subtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile picture preview"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col items-center justify-center max-w-full"
      >
        {showImg ? (
          <img
            src={resolvedUrl}
            alt={name || 'Profile photo'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="max-w-full max-h-[76vh] rounded-2xl object-contain shadow-2xl border border-white/10"
          />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-white/15 bg-white/5 px-10 py-10 text-center space-y-4">
            <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-full border-4 border-white/25 bg-gradient-to-br from-[#FCE7F3] to-[#EDE9FE] flex items-center justify-center text-[#6D28D9] font-bold shadow-2xl select-none">
              {initials ? (
                <span className="text-5xl sm:text-6xl">{initials}</span>
              ) : (
                <User className="w-20 h-20" />
              )}
            </div>
            <div className="text-xs text-white/75">
              No custom profile picture set yet
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

interface GgVerifiedBlueTickProps {
  size?: 'xs' | 'sm' | 'md' | number;
  className?: string;
  title?: string;
}

export const GgVerifiedBlueTick: React.FC<GgVerifiedBlueTickProps> = ({
  size = 'sm',
  className = '',
  title = 'KYC Verified',
}) => {
  let dimClass = 'w-4 h-4';
  if (typeof size === 'number') {
    if (size <= 12) dimClass = 'w-3 h-3';
    else if (size <= 14) dimClass = 'w-3.5 h-3.5';
    else if (size <= 16) dimClass = 'w-4 h-4';
    else dimClass = 'w-5 h-5';
  } else if (size === 'xs') {
    dimClass = 'w-3.5 h-3.5';
  } else if (size === 'md') {
    dimClass = 'w-5 h-5';
  }

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center shrink-0 align-middle ${dimClass} ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10.5" fill="#1D9BF0" />
        <path
          d="M8.5 12.2L10.9 14.6L15.8 9.6"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

