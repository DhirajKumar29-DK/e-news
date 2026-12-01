'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { videoService, VideoData } from '@/services/videoService';
import { isRegularVideo } from '@/utils/videoUtils';
import { Play, TrendingUp, Video, Clock } from 'lucide-react';

import { HomeArticlesResponse, ArticleData } from '@/services/articleService';
import { formatTimeAgo } from '@/utils/timeAgo';
import { stripHtml } from '@/utils/textUtils';
import { AdSlot } from '@/components/common';
import { VideoThumbnailOverlay } from '@/components/common/VideoThumbnailOverlay';
import { resolveMediaUrl } from '@/utils/videoThumbnail';

interface HeroSectionProps {
  dynamicData?: HomeArticlesResponse | null;
  allArticles?: ArticleData[];
}

export const HeroSection: React.FC<HeroSectionProps> = ({ dynamicData, allArticles = [] }) => {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [latestVideos, setLatestVideos] = useState<VideoData[]>([]);

  useEffect(() => {
    let isMounted = true;
    videoService.getVideos({ limit: 12, status: 'PUBLISHED', sortBy: 'publishedAt', sortOrder: 'desc' })
      .then(res => {
        if (isMounted && res && res.videos && res.videos.length > 0) {
          const regularOnly = res.videos.filter(isRegularVideo);
          setLatestVideos(regularOnly.slice(0, 4));
        }
      })
      .catch(err => console.error('Error fetching latest videos for hero section:', err));
    return () => { isMounted = false; };
  }, []);

  const handleArticleClick = (id: string) => {
    router.push(`/article/${id}`);
  };

  // While data is fetching from DB, render a sleek newspaper skeleton to prevent any mock flash
  if (!dynamicData) {
    return (
      <section className="py-6 px-4 sm:px-8 lg:px-10 max-w-[1440px] mx-auto animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column Skeleton */}
          <div className="hidden lg:block lg:col-span-3 space-y-4 bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="h-5 w-36 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="pt-3 space-y-2">
                  <div className="h-3 w-16 bg-red-100 dark:bg-red-950/40 rounded"></div>
                  <div className="h-4 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
                  <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded"></div>
                </div>
              ))}
            </div>
          </div>

          {/* Center Column Skeleton */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="aspect-[16/9] bg-slate-200 dark:bg-slate-800"></div>
              <div className="p-5 space-y-3">
                <div className="h-7 w-4/5 bg-slate-200 dark:bg-slate-700 rounded"></div>
                <div className="h-4 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
                <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-700 rounded"></div>
              </div>
            </div>
            {/* Desktop Center Skeleton: 4 Cards */}
            <div className="hidden lg:block space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex space-x-4">
                  <div className="w-28 sm:w-36 aspect-[16/10] bg-slate-200 dark:bg-slate-700 rounded-lg shrink-0"></div>
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-16 bg-red-100 dark:bg-red-950/40 rounded"></div>
                    <div className="h-4 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
                    <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-700 rounded"></div>
                  </div>
                </div>
              ))}
            </div>

            {/* Mobile Center Skeleton: 10 Cards */}
            <div className="block lg:hidden space-y-3.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                <div key={i} className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex space-x-3.5 sm:space-x-4">
                  <div className="w-28 sm:w-36 aspect-[16/10] bg-slate-200 dark:bg-slate-700 rounded-lg shrink-0"></div>
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-16 bg-red-100 dark:bg-red-950/40 rounded"></div>
                    <div className="h-4 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
                    <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-700 rounded"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column Skeleton */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div className="h-5 w-32 bg-slate-200 dark:bg-slate-700 rounded"></div>
              <div className="grid grid-cols-2 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="aspect-video bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
                ))}
              </div>
            </div>
            <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div className="h-5 w-28 bg-slate-200 dark:bg-slate-700 rounded"></div>
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex space-x-2.5 items-center">
                    <div className="h-6 w-6 bg-slate-200 dark:bg-slate-700 rounded"></div>
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-12 bg-red-100 dark:bg-red-950/40 rounded"></div>
                      <div className="h-3.5 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 1. Dynamic Center Lead Story (Only from real DB)
  const leadArticle = dynamicData.leadStory ? {
    id: dynamicData.leadStory.slug || dynamicData.leadStory.id,
    title: stripHtml(dynamicData.leadStory.title),
    summary: stripHtml(dynamicData.leadStory.subHeadline) || stripHtml(dynamicData.leadStory.content).slice(0, 160) + '...',
    imageUrl: resolveMediaUrl(dynamicData.leadStory.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=1200&q=80',
    hasVideo: Boolean(dynamicData.leadStory.featuredVideo),
    category: dynamicData.leadStory.category.toUpperCase(),
    timeAgo: formatTimeAgo(dynamicData.leadStory.publishedAt || dynamicData.leadStory.createdAt),
    readTime: { en: `${dynamicData.leadStory.readTimeMinutes || 3} min read`, hi: `${dynamicData.leadStory.readTimeMinutes || 3} मिनट पढ़ें` }
  } : null;

  // 2. Dynamic Center 4 Sub-leads (Only from real DB)
  const subLeads = (dynamicData.subLeads || []).map(sub => ({
    id: sub.slug || sub.id,
    title: stripHtml(sub.title),
    imageUrl: resolveMediaUrl(sub.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
    hasVideo: Boolean(sub.featuredVideo),
    category: sub.category.toUpperCase(),
    timeAgo: formatTimeAgo(sub.publishedAt || sub.createdAt),
    readTime: { en: `${sub.readTimeMinutes || 3} min read`, hi: `${sub.readTimeMinutes || 3} मिनट पढ़ें` }
  }));

  // 4. Dynamic Right 1-5 Top Trending (TOP NEWS from real DB)
  const trendingList = (dynamicData.trending || []).map((item, idx) => ({
    id: item.slug || item.id,
    rank: idx + 1,
    title: stripHtml(item.title),
    category: item.category.toUpperCase(),
    timeAgo: formatTimeAgo(item.publishedAt || item.createdAt)
  }));

  // Top News & Lead Story identifiers to strictly prevent duplicate news
  const topNewsIds = new Set(trendingList.map(t => String(t.id).toLowerCase()));
  const topNewsTitles = new Set(trendingList.map(t => String(typeof t.title === 'string' ? t.title : ((t.title as any)?.en || '')).trim().toLowerCase()));
  const leadId = leadArticle ? String(leadArticle.id).toLowerCase() : '';
  const leadTitle = leadArticle ? String(typeof leadArticle.title === 'string' ? leadArticle.title : ((leadArticle.title as any)?.en || '')).trim().toLowerCase() : '';

  // 3. Dynamic Left 5 Quick Highlights (Honors Quick Highlights Strip from Admin)
  const candidateHighlights = dynamicData.quickHighlights || [];
  const seenHighlightIds = new Set<string>();
  const uniqueHighlights: any[] = [];
  for (const item of candidateHighlights) {
    if (!item) continue;
    const id = String(item.slug || item.id || '').toLowerCase();
    if (id && !seenHighlightIds.has(id)) {
      seenHighlightIds.add(id);
      uniqueHighlights.push(item);
    }
  }

  const leftHeadlines = uniqueHighlights.slice(0, 5).map(item => ({
    id: item.slug || item.id,
    title: item.title,
    category: (item.category || 'NEWS').toUpperCase(),
    timeAgo: formatTimeAgo(item.publishedAt || item.createdAt)
  }));

  // 5. Dynamic Mobile Hero Articles (Exactly 10 articles below main lead)
  const candidateMobileArticles: any[] = [
    ...(dynamicData.subLeads || []),
    ...allArticles,
    ...(dynamicData.trending || []),
    ...(dynamicData.quickHighlights || [])
  ];

  const seenMobileIds = new Set<string>();
  const seenMobileTitles = new Set<string>();
  if (leadId) seenMobileIds.add(leadId);
  if (leadTitle) seenMobileTitles.add(leadTitle);

  const mobileSubLeads: {
    id: string;
    title: string | { en?: string; hi?: string };
    imageUrl: string;
    hasVideo: boolean;
    category: string;
    timeAgo: ReturnType<typeof formatTimeAgo>;
    readTime: { en: string; hi: string };
  }[] = [];

  for (const art of candidateMobileArticles) {
    if (!art) continue;
    const artId = String(art.slug || art.id || '').toLowerCase();
    const rawTitle = typeof art.title === 'string' ? art.title : (art.title?.en || art.title?.hi || '');
    const cleanTitle = stripHtml(rawTitle).trim().toLowerCase();

    if (!artId || !cleanTitle) continue;
    if (seenMobileIds.has(artId) || seenMobileTitles.has(cleanTitle)) continue;

    seenMobileIds.add(artId);
    seenMobileTitles.add(cleanTitle);

    mobileSubLeads.push({
      id: art.slug || art.id,
      title: stripHtml(art.title),
      imageUrl: resolveMediaUrl(art.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
      hasVideo: Boolean(art.featuredVideo),
      category: (art.category || 'NEWS').toUpperCase(),
      timeAgo: formatTimeAgo(art.publishedAt || art.createdAt),
      readTime: { en: `${art.readTimeMinutes || 3} min read`, hi: `${art.readTimeMinutes || 3} मिनट पढ़ें` }
    });

    if (mobileSubLeads.length >= 10) break;
  }

  return (
    <section className="py-6 px-4 sm:px-8 lg:px-10 max-w-[1440px] mx-auto">
      {/* 3-Column Asymmetric Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* ========================================================= */}
        {/* 1. LEFT COLUMN: 5 TEXT-ONLY HEADLINES WITH CATEGORY TAGS (3 Cols) */}
        {/* ========================================================= */}
        <div className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 self-start space-y-3 bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="border-b-2 border-jagran-red pb-1.5 mb-1">
            <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
              QUICK HIGHLIGHTS
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {leftHeadlines.map((item) => (
              <article
                key={item.id}
                onClick={() => handleArticleClick(item.id)}
                className="py-2.5 first:pt-0 last:pb-0 cursor-pointer group"
              >
                <span className="text-xs font-black uppercase text-jagran-red block mb-0.5">
                  {item.category}
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-jagran-red transition-colors leading-snug">
                  {t(item.title)}
                </h3>
                <span className="text-xs text-slate-400 block mt-0.5 font-medium">
                  {t(item.timeAgo)}
                </span>
              </article>
            ))}
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. CENTER COLUMN: BIG 16:9 LEAD CARD + 4 SUB-LEADS (6 Cols) */}
        {/* ========================================================= */}
        <div className="lg:col-span-6 space-y-6">

          {/* Main 16:9 Lead Feature Story */}
          {leadArticle && (
            <article
              onClick={() => handleArticleClick(leadArticle.hasVideo ? `${leadArticle.id}?play=1` : leadArticle.id)}
              className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden cursor-pointer transition-all group"
            >
              <div className="aspect-[16/9] bg-slate-900 overflow-hidden relative">
                <img
                  src={leadArticle.imageUrl}
                  alt={typeof leadArticle.title === 'string' ? leadArticle.title : t(leadArticle.title)}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3.5 left-3.5 bg-jagran-red text-white text-xs font-black px-3 py-1 rounded uppercase">
                  {leadArticle.category}
                </span>
                <VideoThumbnailOverlay hasVideo={leadArticle.hasVideo} variant="hero" />
              </div>

              <div className="p-5 sm:p-6 space-y-3">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black font-serif text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-tight break-words [overflow-wrap:anywhere]">
                  {typeof leadArticle.title === 'string' ? leadArticle.title : t(leadArticle.title)}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                  {typeof leadArticle.summary === 'string' ? leadArticle.summary : t(leadArticle.summary)}
                </p>
                <div className="text-xs text-slate-500 pt-2.5 border-t border-slate-100 dark:border-slate-800 font-semibold flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{typeof leadArticle.timeAgo === 'string' ? leadArticle.timeAgo : t(leadArticle.timeAgo)}</span>
                  <span>•</span>
                  <span>{t(leadArticle.readTime)}</span>
                </div>
              </div>
            </article>
          )}

          {/* Desktop: Stack of 4 Horizontal Sub-Lead Cards (Strictly 4 on Desktop) */}
          <div className="hidden lg:block space-y-4">
            {subLeads.map((sub) => (
              <article
                key={sub.id}
                onClick={() => handleArticleClick(sub.hasVideo ? `${sub.id}?play=1` : sub.id)}
                className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer transition-all group flex space-x-4 items-center"
              >
                <div className="w-28 sm:w-36 aspect-[16/10] rounded-lg overflow-hidden bg-slate-100 shrink-0 relative">
                  <img
                    src={sub.imageUrl}
                    alt={t(sub.title)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <VideoThumbnailOverlay hasVideo={sub.hasVideo} variant="thumb" />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <span className="text-xs font-black uppercase text-jagran-red block">
                    {sub.category}
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug line-clamp-3 break-words [overflow-wrap:anywhere]">
                    {t(sub.title)}
                  </h3>
                  <div className="flex items-center text-xs text-slate-400 font-medium space-x-1.5 pt-0.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{typeof sub.timeAgo === 'string' ? sub.timeAgo : t(sub.timeAgo)}</span>
                    <span>•</span>
                    <span>{t(sub.readTime)}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Mobile: Exactly 10 Articles below Main Lead Story */}
          <div className="block lg:hidden space-y-3.5">
            {mobileSubLeads.map((sub) => (
              <article
                key={`mob-${sub.id}`}
                onClick={() => handleArticleClick(sub.hasVideo ? `${sub.id}?play=1` : sub.id)}
                className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 cursor-pointer transition-all group flex space-x-3.5 sm:space-x-4 items-center shadow-xs"
              >
                <div className="w-28 sm:w-36 aspect-[16/10] rounded-lg overflow-hidden bg-slate-100 shrink-0 relative">
                  <img
                    src={sub.imageUrl}
                    alt={t(sub.title)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <VideoThumbnailOverlay hasVideo={sub.hasVideo} variant="thumb" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <span className="text-[11px] sm:text-xs font-black uppercase text-jagran-red block">
                    {sub.category}
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug line-clamp-3 break-words [overflow-wrap:anywhere]">
                    {t(sub.title)}
                  </h3>
                  <div className="flex items-center text-[11px] sm:text-xs text-slate-400 font-medium space-x-1.5 pt-0.5">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{typeof sub.timeAgo === 'string' ? sub.timeAgo : t(sub.timeAgo)}</span>
                    <span>•</span>
                    <span>{t(sub.readTime)}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>

        </div>

        {/* ========================================================= */}
        {/* 3. RIGHT COLUMN: 2X2 VIDEOS + 1-5 TOP NEWS (3 Cols)       */}
        {/* ========================================================= */}
        <div className="lg:col-span-3 lg:sticky lg:top-24 self-start space-y-4">

          {/* Advertisement Slot Above Latest Videos */}
          <AdSlot slot="LATEST_VIDEOS_TOP" />

          {/* LATEST VIDEOS (2x2 Grid) - DYNAMIC FROM DATABASE */}
          <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b-2 border-jagran-red pb-1">
              <button
                onClick={() => router.push('/videos')}
                className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center space-x-1.5 hover:text-jagran-red transition-colors cursor-pointer"
              >
                <Video className="w-4 h-4 text-jagran-red" />
                <span>LATEST VIDEOS</span>
              </button>
              <button
                onClick={() => router.push('/videos')}
                className="text-[11px] font-bold text-jagran-red hover:underline uppercase tracking-tight cursor-pointer"
              >
                View All
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {latestVideos.map((vid) => {
                const thumb = vid.thumbnailUrl || (vid.youtubeId ? `https://img.youtube.com/vi/${vid.youtubeId}/mqdefault.jpg` : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=400');
                return (
                  <div
                    key={vid.id}
                    onClick={() => router.push(`/videos?v=${encodeURIComponent(vid.slug || vid.id)}&play=1`)}
                    className="group cursor-pointer space-y-1"
                  >
                    <div className="aspect-video bg-slate-900 rounded-lg overflow-hidden relative shadow-2xs">
                      <img src={thumb} alt={vid.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="w-6 h-6 rounded-full bg-jagran-red text-white flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                          <Play className="w-3 h-3 fill-white ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-jagran-red transition-colors leading-tight line-clamp-2">
                      {vid.title}
                    </h4>
                  </div>
                );
              })}
            </div>
          </div>

          {/* TOP NEWS 1 to 5 Numbered Sidebar (Hidden on Mobile, Visible on Desktop) */}
          <div className="hidden lg:block bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b-2 border-jagran-red pb-1">
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center space-x-1.5">
                <TrendingUp className="w-4 h-4 text-jagran-red" />
                <span>TOP NEWS</span>
              </h3>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trendingList.map((item) => (
                <article
                  key={item.id}
                  onClick={() => handleArticleClick(item.id)}
                  className="py-2 first:pt-0 last:pb-0 flex space-x-2.5 items-start group cursor-pointer"
                >
                  <span className="font-sans font-black text-lg text-jagran-red/70 group-hover:text-jagran-red transition-colors w-4 shrink-0 leading-none">
                    {item.rank}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-black uppercase text-jagran-red block mb-0.5">
                      {item.category}
                    </span>
                    <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 group-hover:text-jagran-red transition-colors leading-snug">
                      {t(item.title)}
                    </h4>
                  </div>
                </article>
              ))}
            </div>
          </div>

        </div>

      </div>
    </section>
  );
};
