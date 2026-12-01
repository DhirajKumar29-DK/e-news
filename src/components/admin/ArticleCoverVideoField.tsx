'use client';

import React, { useState } from 'react';
import { Film, UploadCloud, Link2, Trash2, CheckCircle2 } from 'lucide-react';
import { articleService } from '@/services/articleService';
import {
  captureVideoThumbnailFile,
  extractYouTubeId,
  getYouTubeThumbnail
} from '@/utils/videoThumbnail';
import { ArticleMediaPlayer } from '@/components/common/ArticleMediaPlayer';

interface ArticleCoverVideoFieldProps {
  videoUrl: string;
  onVideoUrlChange: (url: string) => void;
  featuredImage: string;
  onFeaturedImageChange: (url: string) => void;
  disabled?: boolean;
  onError?: (msg: string) => void;
  onSuccess?: (msg: string) => void;
}

/**
 * Shared Exclusive Short Video Clip uploader/URL control for Admin & Reporter Article CMS forms.
 * Automatically extracts and uploads a cover thumbnail if no Cover Image is currently set.
 */
export const ArticleCoverVideoField: React.FC<ArticleCoverVideoFieldProps> = ({
  videoUrl,
  onVideoUrlChange,
  featuredImage,
  onFeaturedImageChange,
  disabled = false,
  onError,
  onSuccess
}) => {
  const [inputMode, setInputMode] = useState<'upload' | 'url'>('upload');
  const [isUploading, setIsUploading] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const processVideoUpload = async (file: File) => {
    try {
      setIsUploading(true);
      setStatusNote('Uploading exclusive video clip...');
      onError?.('');

      const uploadedVideoUrl = await articleService.uploadVideo(file);
      onVideoUrlChange(uploadedVideoUrl);

      if (!featuredImage.trim()) {
        setStatusNote('Generating video cover thumbnail...');
        const thumbFile = await captureVideoThumbnailFile(file);
        if (thumbFile) {
          try {
            const thumbUrl = await articleService.uploadImage(thumbFile);
            onFeaturedImageChange(thumbUrl);
            onSuccess?.('Exclusive video uploaded & thumbnail auto-captured!');
          } catch {
            onSuccess?.('Exclusive video clip uploaded!');
          }
        } else {
          onSuccess?.('Exclusive video clip uploaded!');
        }
      } else {
        onSuccess?.('Exclusive video clip uploaded!');
      }
    } catch (err: any) {
      onError?.(err?.message || 'Failed to upload video clip.');
    } finally {
      setIsUploading(false);
      setStatusNote('');
    }
  };

  const handleVideoUrlInput = (val: string) => {
    onVideoUrlChange(val);
    if (!featuredImage.trim()) {
      const ytId = extractYouTubeId(val);
      if (ytId) {
        onFeaturedImageChange(getYouTubeThumbnail(ytId));
      }
    }
  };

  return (
    <div className="pt-4 mt-2 border-t border-slate-100 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <Film className="w-4 h-4 text-red-600" />
          <div>
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
              Exclusive Video Clip <span className="text-slate-400 font-semibold normal-case">(10–20 sec • Optional)</span>
            </h4>
            <p className="text-[10.5px] text-slate-500">
              When attached, this video plays directly at the article cover spot; its thumbnail shows on homepage/lead cards.
            </p>
          </div>
        </div>

        {!disabled && (
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center space-x-1 ${
                inputMode === 'upload'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UploadCloud className="w-3 h-3" />
              <span>Upload Clip</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('url')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center space-x-1 ${
                inputMode === 'url'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Link2 className="w-3 h-3" />
              <span>Video URL</span>
            </button>
          </div>
        )}
      </div>

      {!disabled && (
        inputMode === 'upload' ? (
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f && !isUploading) processVideoUpload(f);
            }}
            className="border-2 border-dashed border-slate-200 hover:border-red-400 bg-slate-50/70 hover:bg-red-50/20 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer transition-all group"
          >
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/*"
              disabled={isUploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) processVideoUpload(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            {isUploading ? (
              <div className="flex items-center space-x-3 py-1 mx-auto">
                <div className="w-5 h-5 border-2 border-red-600 border-t-transparent rounded-full animate-spin shrink-0" />
                <span className="text-xs font-bold text-slate-700 animate-pulse">
                  {statusNote || 'Uploading video...'}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 group-hover:text-red-600 flex items-center justify-center shrink-0 shadow-2xs">
                    <Film className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-800 group-hover:text-red-600 block truncate">
                      {videoUrl ? 'Replace Exclusive Video Clip' : 'Click or drop 10–20s exclusive video (MP4, WebM, MOV)'}
                    </span>
                    <span className="text-[10.5px] text-slate-400 block">
                      Thumbnail automatically extracts from video if Cover Photo is empty
                    </span>
                  </div>
                </div>
                {videoUrl && (
                  <span className="hidden sm:inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-full shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Attached</span>
                  </span>
                )}
              </>
            )}
          </label>
        ) : (
          <input
            type="url"
            placeholder="Paste direct .mp4 video URL or YouTube Shorts link..."
            value={videoUrl}
            onChange={(e) => handleVideoUrlInput(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
          />
        )
      )}

      {videoUrl && (
        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 relative shadow-xs">
          <ArticleMediaPlayer
            videoUrl={videoUrl}
            posterUrl={featuredImage || null}
            title="Cover Video Preview"
          />
          {!disabled && (
            <button
              type="button"
              onClick={() => onVideoUrlChange('')}
              className="absolute top-3 right-3 z-20 px-2.5 py-1.5 rounded-lg bg-black/75 hover:bg-red-600 text-white text-xs font-bold backdrop-blur-sm transition-colors cursor-pointer flex items-center space-x-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Video</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
