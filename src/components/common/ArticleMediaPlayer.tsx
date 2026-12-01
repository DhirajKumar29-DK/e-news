'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, Film } from 'lucide-react';
import { extractYouTubeId, resolveMediaUrl } from '@/utils/videoThumbnail';

interface ArticleMediaPlayerProps {
  videoUrl: string;
  posterUrl?: string | null;
  title?: string;
  autoPlay?: boolean;
  className?: string;
}

/**
 * Responsive 16:9 Cover Video Player used in Article Detail Hero slot & CMS preview.
 * Displays the cover photo/thumbnail cleanly until Play is clicked.
 */
export const ArticleMediaPlayer: React.FC<ArticleMediaPlayerProps> = ({
  videoUrl,
  posterUrl,
  title = 'Exclusive News Video',
  autoPlay = false,
  className = ''
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasStarted, setHasStarted] = useState(autoPlay);
  const [hasError, setHasError] = useState(false);

  const ytId = extractYouTubeId(videoUrl);
  const resolvedVideo = resolveMediaUrl(videoUrl);
  const resolvedPoster = resolveMediaUrl(posterUrl);

  useEffect(() => {
    if (!autoPlay || ytId || !videoRef.current) return;
    const playPromise = videoRef.current.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setHasStarted(false);
      });
    }
  }, [autoPlay, ytId, resolvedVideo]);

  if (ytId) {
    return (
      <div className={`w-full aspect-[16/9] bg-slate-950 overflow-hidden relative ${className}`}>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1${autoPlay ? '&autoplay=1' : ''}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full border-0"
        />
        <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center space-x-1.5 bg-red-600/95 text-white text-[10px] font-black px-2.5 py-1 rounded shadow uppercase tracking-wider">
          <Film className="w-3 h-3" />
          <span>EXCLUSIVE VIDEO</span>
        </span>
      </div>
    );
  }

  if (hasError && resolvedPoster) {
    return (
      <div className={`w-full aspect-[16/9] bg-slate-900 overflow-hidden relative ${className}`}>
        <img
          src={resolvedPoster}
          alt={title}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const handlePlayOverlayClick = () => {
    setHasStarted(true);
    if (videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
  };

  return (
    <div className={`w-full aspect-[16/9] bg-black overflow-hidden relative group ${className}`}>
      <video
        ref={videoRef}
        src={resolvedVideo}
        poster={resolvedPoster || undefined}
        controls
        playsInline
        preload="metadata"
        autoPlay={autoPlay}
        onPlay={() => setHasStarted(true)}
        onError={() => setHasError(true)}
        className="w-full h-full object-contain bg-black"
      />

      {!hasStarted && (
        <button
          type="button"
          onClick={handlePlayOverlayClick}
          className="absolute inset-0 flex flex-col items-center justify-center bg-black/25 hover:bg-black/35 transition-colors cursor-pointer group"
          aria-label="Play Exclusive Video"
        >
          <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600/95 hover:bg-red-600 text-white flex items-center justify-center shadow-2xl ring-4 ring-white/30 group-hover:scale-105 transition-transform">
            <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-white ml-1" />
          </span>
        </button>
      )}

      <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center space-x-1.5 bg-red-600/95 text-white text-[10px] font-black px-2.5 py-1 rounded shadow uppercase tracking-wider">
        <Film className="w-3 h-3" />
        <span>EXCLUSIVE VIDEO</span>
      </span>
    </div>
  );
};
