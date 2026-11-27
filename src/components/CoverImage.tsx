import { Disc3 } from 'lucide-react';
import { useState } from 'react';

interface CoverImageProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  spinning?: boolean;
}

export function CoverImage({ src, alt, title, className = '', spinning = false }: CoverImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#232323] via-[#181818] to-[#0E0E0E] text-neutral-300 select-none overflow-hidden ${className}`}
        aria-label={alt}
      >
        <div className="relative flex items-center justify-center">
          <Disc3 className={`w-1/3 h-1/3 min-w-[44px] min-h-[44px] text-[#1DB954] ${spinning ? 'animate-cd-spin' : ''}`} />
        </div>
        {title && (
          <span className="mt-3 px-4 text-center text-xs font-medium text-neutral-400 line-clamp-2">
            {title}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#181818] ${className}`}
    />
  );
}
