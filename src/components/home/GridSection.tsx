'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { ArrowRight, Clock } from 'lucide-react';
import { VideoThumbnailOverlay } from '@/components/common/VideoThumbnailOverlay';

interface GridItem {
  id: string;
  category: string;
  title: any;
  imageUrl: string;
  hasVideo?: boolean;
  timeAgo?: any;
  readTime?: any;
}

interface GridSectionProps {
  title: string;
  categorySlug: string;
  items: GridItem[];
}

export const GridSection: React.FC<GridSectionProps> = ({
  title,
  categorySlug,
  items
}) => {
  const router = useRouter();
  const { t } = useLanguage();

  return (
    <section className="w-full min-w-0 max-w-full py-6 px-4 sm:px-8 lg:px-10 max-w-[1440px] mx-auto overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b-2 border-jagran-red pb-2 mb-6">
        <h2 className="text-2xl sm:text-3xl font-black font-serif uppercase tracking-tight text-slate-900 dark:text-white">
          {title}
        </h2>
        <button
          onClick={() => router.push(`/${categorySlug}`)}
          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-jagran-red hover:text-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center transition-colors"
          title={`View all ${title}`}
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Mobile Layout (< sm): 1 Big Lead Card + Remaining Horizontal Row Cards */}
      <div className="block sm:hidden space-y-3 w-full min-w-0 max-w-full">
        {/* 1st Card: Lead Card on Mobile */}
        {items[0] && (
          <article
            onClick={() => router.push(`/article/${items[0].hasVideo ? `${items[0].id}?play=1` : items[0].id}`)}
            className="w-full min-w-0 max-w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden cursor-pointer transition-all group flex flex-col justify-between"
          >
            <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
              <img
                src={items[0].imageUrl}
                alt={t(items[0].title)}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop&q=80';
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <span className="absolute top-2.5 left-2.5 bg-slate-950/85 text-white text-[10px] font-black px-2.5 py-1 rounded uppercase tracking-wider">
                {items[0].category}
              </span>
              <VideoThumbnailOverlay hasVideo={items[0].hasVideo} variant="card" />
            </div>
            <div className="p-4 flex-1 w-full min-w-0 flex flex-col justify-between space-y-2.5">
              <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug break-words [overflow-wrap:anywhere]">
                {t(items[0].title)}
              </h3>
              {items[0].timeAgo && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center text-[11px] text-slate-500 font-medium">
                  <Clock className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
                  <span>{t(items[0].timeAgo)}</span>
                </div>
              )}
            </div>
          </article>
        )}

        {/* 2nd, 3rd, 4th Cards: Horizontal Row (Left Image, Right Text) */}
        {items.slice(1).map((item) => (
          <article
            key={item.id}
            onClick={() => router.push(`/article/${item.hasVideo ? `${item.id}?play=1` : item.id}`)}
            className="w-full min-w-0 max-w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden cursor-pointer transition-all group flex flex-row items-center p-2.5 gap-3"
          >
            <div className="w-28 h-20 rounded-lg overflow-hidden relative shrink-0 bg-slate-100 dark:bg-slate-800">
              <img
                src={item.imageUrl}
                alt={t(item.title)}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop&q=80';
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <VideoThumbnailOverlay hasVideo={item.hasVideo} variant="thumb" />
            </div>
            <div className="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-jagran-red block mb-1">
                  {item.category}
                </span>
                <h4 className="text-xs font-serif font-bold text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors line-clamp-3 leading-snug break-words [overflow-wrap:anywhere]">
                  {t(item.title)}
                </h4>
              </div>
              {item.timeAgo && (
                <div className="pt-1 flex items-center text-[10px] text-slate-400 font-medium space-x-1">
                  <Clock className="w-3 h-3 text-slate-400 mr-1 shrink-0" />
                  <span>{t(item.timeAgo)}</span>
                  {item.readTime && (
                    <>
                      <span>•</span>
                      <span>{t(item.readTime)}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Desktop / Tablet Grid (sm:grid) - 100% UNCHANGED */}
      <div className="hidden sm:grid w-full min-w-0 max-w-full sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {items.slice(0, 4).map((item) => (
          <article
            key={item.id}
            onClick={() => router.push(`/article/${item.hasVideo ? `${item.id}?play=1` : item.id}`)}
            className="w-full min-w-0 max-w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden cursor-pointer transition-all group flex flex-col justify-between"
          >
            <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
              <img
                src={item.imageUrl}
                alt={t(item.title)}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop&q=80';
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <span className="absolute top-2.5 left-2.5 bg-slate-950/85 text-white text-[10px] sm:text-[11px] font-black px-2.5 py-1 rounded uppercase tracking-wider">
                {item.category}
              </span>
              <VideoThumbnailOverlay hasVideo={item.hasVideo} variant="card" />
            </div>
            <div className="p-4 flex-1 w-full min-w-0 flex flex-col justify-between space-y-3">
              <h3 className="text-sm sm:text-base font-serif font-bold text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug line-clamp-3 break-words [overflow-wrap:anywhere]">
                {t(item.title)}
              </h3>
              {item.timeAgo && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center text-[11px] text-slate-500 font-medium space-x-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
                  <span>{t(item.timeAgo)}</span>
                  {item.readTime && (
                    <>
                      <span>•</span>
                      <span>{t(item.readTime)}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
