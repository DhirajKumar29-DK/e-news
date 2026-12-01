import { API_BASE_URL } from '@/config/env';

export function extractYouTubeId(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|shorts\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export function getYouTubeThumbnail(youtubeId: string): string {
  return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const backendOrigin = API_BASE_URL.replace(/\/$/, '').replace(/\/api\/v1$/, '');
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${backendOrigin}${cleanPath}`;
}

/**
 * Extracts a clean JPEG thumbnail File from a user-selected Video File in browser
 * so Homepage / Lead / WhatsApp cards always display a crisp thumbnail frame.
 */
export async function captureVideoThumbnailFile(videoFile: File): Promise<File | null> {
  if (typeof window === 'undefined' || !videoFile) return null;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(videoFile);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let settled = false;
    const cleanup = (result: File | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timeoutId = setTimeout(() => cleanup(null), 6000);

    video.onerror = () => cleanup(null);

    video.onloadedmetadata = () => {
      const targetTime =
        video.duration && Number.isFinite(video.duration) && video.duration > 0.5
          ? Math.min(0.6, video.duration * 0.2)
          : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        cleanup(null);
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 1280;
        const vh = video.videoHeight || 720;
        if (!vw || !vh) {
          cleanup(null);
          return;
        }
        const maxWidth = 1280;
        const scale = vw > maxWidth ? maxWidth / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vw * scale);
        canvas.height = Math.round(vh * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              cleanup(null);
              return;
            }
            const file = new File([blob], `video-thumb-${Date.now()}.jpg`, {
              type: 'image/jpeg'
            });
            cleanup(file);
          },
          'image/jpeg',
          0.86
        );
      } catch {
        cleanup(null);
      }
    };

    video.src = objectUrl;
  });
}
