import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { safeImageSrc } from '../utils/rules';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function SafeImage({ src, alt, className = '' }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = safeImageSrc(src);

  if (failed || !safeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EEF1F5] text-[#64748B] ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="h-6 w-6 mb-2 stroke-[1.5]" />
        <span className="text-xs px-3 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
