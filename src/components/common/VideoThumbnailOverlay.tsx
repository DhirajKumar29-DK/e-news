import React from 'react';
import { Play } from 'lucide-react';

interface VideoThumbnailOverlayProps {
  hasVideo?: boolean;
  variant?: 'hero' | 'card' | 'thumb';
}

/**
 * Consistent play indicator rendered on article card thumbnails that carry an Exclusive Video Clip.
 */
export const VideoThumbnailOverlay: React.FC<VideoThumbnailOverlayProps> = ({
  hasVideo,
  variant = 'card'
}) => {
  if (!hasVideo) return null;

  if (variant === 'hero') {
    return (
      <>
        <span className="pointer-events-none absolute top-3.5 right-3.5 bg-red-600/95 text-white text-[10px] font-black px-2.5 py-1 rounded uppercase tracking-wider flex items-center space-x-1 shadow-md">
          <Play className="w-3 h-3 fill-white" />
          <span>VIDEO</span>
        </span>
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 group-hover:bg-black/25 transition-colors">
          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-2xl ring-4 ring-white/30 group-hover:scale-105 transition-transform">
            <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white ml-0.5" />
          </span>
        </span>
      </>
    );
  }

  if (variant === 'thumb') {
    return (
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
        <span className="w-7 h-7 rounded-full bg-red-600/90 text-white flex items-center justify-center shadow ring-2 ring-white/40">
          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
        </span>
      </span>
    );
  }

  return (
    <span className="pointer-events-none absolute bottom-2.5 right-2.5 bg-red-600/95 text-white text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider flex items-center space-x-1 shadow">
      <Play className="w-2.5 h-2.5 fill-white" />
      <span>VIDEO</span>
    </span>
  );
};
