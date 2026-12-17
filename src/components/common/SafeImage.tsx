import { Image as ImageIcon } from 'lucide-react';
import { CSSProperties, useState } from 'react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  style,
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F8F9FB] text-[#667085] p-2 text-center">
        <ImageIcon className="w-5 h-5 text-[#98A2B3]" aria-hidden="true" />
        {fallbackLabel && (
          <span className="text-[11px] font-medium mt-1 truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      style={style}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
