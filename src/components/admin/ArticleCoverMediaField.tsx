'use client';

import React, { useState } from 'react';
import {
  Image as ImageIcon, Film, UploadCloud, Link2, Trash2, CheckCircle2
} from 'lucide-react';
import { articleService } from '@/services/articleService';
import {
  captureVideoThumbnailFile,
  extractYouTubeId,
  getYouTubeThumbnail,
  resolveMediaUrl
} from '@/utils/videoThumbnail';
import { ArticleMediaPlayer } from '@/components/common/ArticleMediaPlayer';

export type CoverMediaType = 'image' | 'video';

interface ArticleCoverMediaFieldProps {
  mediaType: CoverMediaType;
  onMediaTypeChange: (type: CoverMediaType) => void;
  featuredImage: string;
  onFeaturedImageChange: (url: string) => void;
  featuredVideo: string;
  onFeaturedVideoChange: (url: string) => void;
  imageCaption?: string;
  title?: string;
  disabled?: boolean;
  onError?: (msg: string) => void;
  onSuccess?: (msg: string) => void;
}

/**
 * Unified 16:9 Lead Cover Media selector shared across Admin & Reporter Article forms.
 * Allows choosing either a Cover Photo OR an Exclusive 10-20s Video Clip (with automatic frame thumbnail).
 */
export const ArticleCoverMediaField: React.FC<ArticleCoverMediaFieldProps> = ({
  mediaType,
  onMediaTypeChange,
  featuredImage,
  onFeaturedImageChange,
  featuredVideo,
  onFeaturedVideoChange,
  imageCaption = '',
  title = 'Lead Cover Media (16:9 Aspect Ratio)',
  disabled = false,
  onError,
  onSuccess
}) => {
  const [imageInputMode, setImageInputMode] = useState<'upload' | 'url'>('upload');
  const [videoInputMode, setVideoInputMode] = useState<'upload' | 'url'>('upload');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoStatusNote, setVideoStatusNote] = useState('');

  const uploadCoverImageFile = async (file: File) => {
    try {
      setIsUploadingImage(true);
      onError?.('');
      const uploadedUrl = await articleService.uploadImage(file);
      onFeaturedImageChange(uploadedUrl);
      onSuccess?.('Image uploaded successfully!');
    } catch (err: any) {
      onError?.(err?.message || 'Failed to upload image. Please try again.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const uploadCoverVideoFile = async (file: File) => {
    try {
      setIsUploadingVideo(true);
      setVideoStatusNote('Uploading exclusive video clip...');
      onError?.('');

      const uploadedVideoUrl = await articleService.uploadVideo(file);
      onFeaturedVideoChange(uploadedVideoUrl);

      // Automatically extract a crisp thumbnail frame from the uploaded video for homepage/lead cards
      setVideoStatusNote('Generating video cover thumbnail...');
      const thumbFile = await captureVideoThumbnailFile(file);
      if (thumbFile) {
        try {
          const thumbUrl = await articleService.uploadImage(thumbFile);
          onFeaturedImageChange(thumbUrl);
          onSuccess?.('Exclusive video uploaded & thumbnail auto-generated!');
        } catch {
          onSuccess?.('Exclusive video clip uploaded!');
        }
      } else {
        onSuccess?.('Exclusive video clip uploaded!');
      }
    } catch (err: any) {
      onError?.(err?.message || 'Failed to upload video clip.');
    } finally {
      setIsUploadingVideo(false);
      setVideoStatusNote('');
    }
  };

  const handleVideoUrlChange = (val: string) => {
    onFeaturedVideoChange(val);
    const ytId = extractYouTubeId(val);
    if (ytId) {
      onFeaturedImageChange(getYouTubeThumbnail(ytId));
    }
  };

  const handleSwitchMode = (nextMode: CoverMediaType) => {
    if (disabled || nextMode === mediaType) return;
    onMediaTypeChange(nextMode);
    if (nextMode === 'image') {
      // Clear exclusive video so saving as Photo publishes strictly as an image article
      onFeaturedVideoChange('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Primary Media Type Switch (Photo vs Exclusive Video) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
        <div className="flex items-center space-x-2">
          {mediaType === 'video' ? (
            <Film className="w-4 h-4 text-red-600" />
          ) : (
            <ImageIcon className="w-4 h-4 text-red-600" />
          )}
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
            {title}
          </h3>
        </div>

        <div className="flex items-center bg-slate-100 p-0.5 rounded-xl text-xs font-bold border border-slate-200/70">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleSwitchMode('image')}
            className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer disabled:cursor-not-allowed ${
              mediaType === 'image'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Cover Photo</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleSwitchMode('video')}
            className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer disabled:cursor-not-allowed ${
              mediaType === 'video'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-red-700'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Exclusive Video (10–20s)</span>
          </button>
        </div>
      </div>

      {/* MODE 1: COVER PHOTO */}
      {mediaType === 'image' ? (
        <div className="space-y-3">
          {!disabled && (
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">
                Upload a high-resolution cover photo or paste an image link.
              </span>
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setImageInputMode('upload')}
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    imageInputMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <UploadCloud className="w-3 h-3" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageInputMode('url')}
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    imageInputMode === 'url'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  <span>Image URL</span>
                </button>
              </div>
            </div>
          )}

          {!disabled && (
            imageInputMode === 'upload' ? (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file && !isUploadingImage) uploadCoverImageFile(file);
                }}
                className="border-2 border-dashed border-slate-300 hover:border-red-500 bg-slate-50/50 hover:bg-red-50/20 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center cursor-pointer transition-all group"
              >
                <input
                  type="file"
                  accept="image/*"
                  disabled={isUploadingImage}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadCoverImageFile(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                {isUploadingImage ? (
                  <div className="flex flex-col items-center space-y-3 py-3">
                    <div className="w-8 h-8 border-3 border-red-600 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-black text-slate-800 animate-pulse">
                      Uploading image to server...
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-2 text-center">
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-700 group-hover:text-red-600 group-hover:scale-105 flex items-center justify-center transition-all shadow-2xs">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-slate-900 block group-hover:text-red-600 transition-colors">
                        {featuredImage ? 'Click to replace cover photo or drag & drop here' : 'Click to choose photo or drag & drop here'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
                        High-resolution JPG, PNG, or WebP up to 15MB
                      </span>
                    </div>
                  </div>
                )}
              </label>
            ) : (
              <input
                type="url"
                placeholder="https://images.unsplash.com/... or paste direct web image link"
                value={featuredImage}
                onChange={(e) => onFeaturedImageChange(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
              />
            )
          )}

          {featuredImage && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 relative group shadow-2xs">
              <div className="aspect-[16/9] w-full">
                <img
                  src={resolveMediaUrl(featuredImage)}
                  alt="Cover Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=1200';
                  }}
                />
              </div>
              {!disabled && (
                <div className="absolute top-3 right-3 flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => onFeaturedImageChange('')}
                    className="px-2.5 py-1.5 rounded-lg bg-black/70 hover:bg-red-600 text-white text-xs font-bold backdrop-blur-sm transition-colors cursor-pointer flex items-center space-x-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              )}
              {imageCaption && (
                <div className="absolute bottom-0 inset-x-0 bg-black/75 backdrop-blur-xs text-white text-xs px-4 py-1.5 font-medium truncate">
                  {imageCaption}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* MODE 2: EXCLUSIVE VIDEO CLIP (Auto-generates thumbnail for Homepage & Lead cards) */
        <div className="space-y-3">
          {!disabled && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                Plays directly at the cover spot when opened; video thumbnail auto-saves for homepage &amp; lead cards.
              </span>
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setVideoInputMode('upload')}
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    videoInputMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <UploadCloud className="w-3 h-3" />
                  <span>Upload Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVideoInputMode('url')}
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    videoInputMode === 'url'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  <span>Video URL</span>
                </button>
              </div>
            </div>
          )}

          {!disabled && (
            videoInputMode === 'upload' ? (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f && !isUploadingVideo) uploadCoverVideoFile(f);
                }}
                className="border-2 border-dashed border-red-200 hover:border-red-500 bg-red-50/20 hover:bg-red-50/40 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center cursor-pointer transition-all group"
              >
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/*"
                  disabled={isUploadingVideo}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadCoverVideoFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                {isUploadingVideo ? (
                  <div className="flex flex-col items-center space-y-3 py-3">
                    <div className="w-8 h-8 border-3 border-red-600 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-black text-slate-800 animate-pulse">
                      {videoStatusNote || 'Uploading exclusive video...'}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-2 text-center">
                    <div className="w-12 h-12 rounded-xl bg-white border border-red-200 text-red-600 group-hover:scale-105 flex items-center justify-center transition-all shadow-2xs">
                      <Film className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-slate-900 block group-hover:text-red-600 transition-colors">
                        {featuredVideo ? 'Click to replace exclusive video clip' : 'Click to choose 10–20s exclusive video or drag & drop'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium block mt-0.5">
                        MP4, WebM, MOV • Thumbnail is automatically generated from your video
                      </span>
                    </div>
                  </div>
                )}
              </label>
            ) : (
              <input
                type="url"
                placeholder="Paste direct .mp4 video link or YouTube Shorts / Video URL..."
                value={featuredVideo}
                onChange={(e) => handleVideoUrlChange(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
              />
            )
          )}

          {featuredVideo && (
            <div className="space-y-2.5">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 relative shadow-xs">
                <ArticleMediaPlayer
                  videoUrl={featuredVideo}
                  posterUrl={featuredImage || null}
                  title="Cover Video Preview"
                />
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => onFeaturedVideoChange('')}
                    className="absolute top-3 right-3 z-20 px-2.5 py-1.5 rounded-lg bg-black/75 hover:bg-red-600 text-white text-xs font-bold backdrop-blur-sm transition-colors cursor-pointer flex items-center space-x-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Video</span>
                  </button>
                )}
              </div>

              {/* Compact Auto-Generated Thumbnail Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/90">
                <div className="flex items-center space-x-2.5 min-w-0">
                  {featuredImage ? (
                    <img
                      src={resolveMediaUrl(featuredImage)}
                      alt="Video Thumbnail"
                      className="w-16 h-9 rounded-md object-cover border border-slate-300 shrink-0 bg-slate-900"
                    />
                  ) : (
                    <div className="w-16 h-9 rounded-md bg-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center space-x-1 text-[11px] font-bold text-slate-800">
                      {featuredImage ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Cover Thumbnail Ready (Homepage &amp; Lead Cards)</span>
                        </>
                      ) : (
                        <span>Optional Thumbnail Image</span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">
                      {featuredImage
                        ? 'Auto-captured from your video — click Change only if you want a different poster.'
                        : 'Upload a custom poster thumbnail if pasting an external MP4 link.'}
                    </p>
                  </div>
                </div>

                {!disabled && (
                  <label className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0 transition-colors">
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingImage}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadCoverImageFile(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <span>{isUploadingImage ? 'Uploading...' : featuredImage ? 'Change Thumbnail' : 'Upload Thumbnail'}</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
