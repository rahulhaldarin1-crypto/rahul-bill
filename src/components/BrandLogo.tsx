import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { getMediaCrossOrigin, getOptimizedMediaUrl } from '../utils/cloudinary';

interface BrandLogoProps {
  logoDataUrl?: string;
  businessName?: string;
  size?: number;
  className?: string;
  fallbackSrc?: string;
}

export const DEFAULT_CREST_PATH = '/assets/aistudio/1794650211385_79a09583.png';
export const ADMIN_CREST_PATH = '/assets/aistudio/1795721722384_b5ac3ca7.png';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoDataUrl,
  businessName = 'Glamour Galleria',
  size = 64,
  className = '',
  fallbackSrc,
}) => {
  const rawSrc =
    logoDataUrl && logoDataUrl.trim()
      ? logoDataUrl
      : fallbackSrc || DEFAULT_CREST_PATH;
  const src = getOptimizedMediaUrl(rawSrc, 'image');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (imgError) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl bg-gradient-to-br from-[#EC4899] to-[#7E22CE] flex items-center justify-center text-white shadow-sm shrink-0 ${className}`}
      >
        <Sparkles className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
      className={`rounded-xl overflow-hidden shrink-0 max-w-full flex items-center justify-center ${className}`}
    >
      <img
        src={src}
        alt={businessName}
        width={size}
        height={size}
        crossOrigin={getMediaCrossOrigin(src)}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full max-w-full object-contain block"
      />
    </div>
  );
};
