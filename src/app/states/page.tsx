'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MapPin, Clock, TrendingUp, ChevronRight, Home,
  ArrowLeft, RefreshCw, Newspaper
} from 'lucide-react';
import { Header, Footer, SearchModal } from '@/components/common';
import { StateOptionGroups } from '@/components/common/StateOptionGroups';
import { useLanguage } from '@/context/LanguageContext';
import {
  articleService,
  ArticleData,
  StateFeedSection,
  StateCatalogItem
} from '@/services/articleService';
import {
  INDIAN_STATES,
  FEATURED_INDIAN_STATES,
  getStateMeta,
  normalizeStateSlug
} from '@/constants/indianStates';
import { formatTimeAgo } from '@/utils/timeAgo';
import { stripHtml } from '@/utils/textUtils';
import { SITE_URL } from '@/config/env';
import { VideoThumbnailOverlay } from '@/components/common/VideoThumbnailOverlay';
import { resolveMediaUrl } from '@/utils/videoThumbnail';

const FALLBACK_ARTICLE_IMG =
  'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80';

function getDisplayFields(
  article: ArticleData,
  t: (val: { en: string; hi: string } | string) => string
) {
  const slugOrId = article.slug || article.id;
  const cleanTitle = stripHtml(article.title) || 'Untitled';
  const cleanSummary =
    stripHtml(article.subHeadline) ||
    stripHtml(article.content).slice(0, 170) + (article.content ? '...' : '');
  const stateMeta = getStateMeta(article.state);

  return {
    href: article.featuredVideo ? `/article/${slugOrId}?play=1` : `/article/${slugOrId}`,
    title: cleanTitle,
    summary: cleanSummary,
    imageUrl: resolveMediaUrl(article.featuredImage) || FALLBACK_ARTICLE_IMG,
    hasVideo: Boolean(article.featuredVideo),
    categoryLabel: (article.subCategory || article.category || 'NEWS').toUpperCase(),
    stateLabel: stateMeta ? stateMeta.name : '',
    timeAgo: t(formatTimeAgo(article.publishedAt || article.createdAt))
  };
}

function handleImgError(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (img.src !== FALLBACK_ARTICLE_IMG) {
    img.src = FALLBACK_ARTICLE_IMG;
  }
}

function StatesLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse py-4">
      <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-56 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
        <div className="lg:col-span-4 space-y-4">
          <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function StatesHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const initialParamState = normalizeStateSlug(searchParams.get('state')) || '';

  const [selectedState, setSelectedState] = useState<string>(initialParamState);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Overview mode state (All States grouped 4-5 per state)
  const [sections, setSections] = useState<StateFeedSection[]>([]);
  const [statesCatalog, setStatesCatalog] = useState<StateCatalogItem[]>(INDIAN_STATES);
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);

  // Filtered single-state mode
  const [stateArticles, setStateArticles] = useState<ArticleData[]>([]);
  const [isLoadingStateList, setIsLoadingStateList] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalForState, setTotalForState] = useState(0);

  // Sidebar Top News
  const [topNewsArticles, setTopNewsArticles] = useState<ArticleData[]>([]);

  // Keep local selectedState synced if URL query changes (e.g. browser Back/Forward)
  useEffect(() => {
    const paramSlug = normalizeStateSlug(searchParams.get('state')) || '';
    setSelectedState((prev) => (prev === paramSlug ? prev : paramSlug));
  }, [searchParams]);

  // Initial load: grouped active-states feed + TOP NEWS sidebar
  useEffect(() => {
    let active = true;
    setIsLoadingOverview(true);

    articleService
      .getStatesFeed(5)
      .then((res) => {
        if (!active) return;
        setSections(res.sections || []);
        if (res.statesCatalog && res.statesCatalog.length > 0) {
          setStatesCatalog(res.statesCatalog);
        }
      })
      .catch(() => {
        if (active) setSections([]);
      })
      .finally(() => {
        if (active) setIsLoadingOverview(false);
      });

    articleService
      .getHomeArticles()
      .then((homeRes) => {
        if (!active) return;
        if (homeRes?.trending && homeRes.trending.length > 0) {
          setTopNewsArticles(homeRes.trending.slice(0, 5));
        } else {
          articleService
            .getArticles({ status: 'PUBLISHED', limit: 5, sortBy: 'publishedAt', sortOrder: 'desc' })
            .then((topRes) => {
              if (active && topRes.articles) setTopNewsArticles(topRes.articles.slice(0, 5));
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        articleService
          .getArticles({ status: 'PUBLISHED', limit: 5, sortBy: 'publishedAt', sortOrder: 'desc' })
          .then((topRes) => {
            if (active && topRes.articles) setTopNewsArticles(topRes.articles.slice(0, 5));
          })
          .catch(() => {});
      });

    return () => {
      active = false;
    };
  }, []);

  // Load filtered state list whenever selectedState changes to a specific state
  useEffect(() => {
    if (!selectedState) {
      setStateArticles([]);
      setPage(1);
      setTotalPages(1);
      setTotalForState(0);
      return;
    }

    let active = true;
    setIsLoadingStateList(true);
    setPage(1);

    articleService
      .getArticles({
        state: selectedState,
        status: 'PUBLISHED',
        page: 1,
        limit: 10,
        sortBy: 'publishedAt',
        sortOrder: 'desc'
      })
      .then((res) => {
        if (!active) return;
        setStateArticles(res.articles || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotalForState(res.pagination?.total || res.articles?.length || 0);
      })
      .catch(() => {
        if (!active) return;
        setStateArticles([]);
        setTotalPages(1);
        setTotalForState(0);
      })
      .finally(() => {
        if (active) setIsLoadingStateList(false);
      });

    return () => {
      active = false;
    };
  }, [selectedState]);

  const activeStateMeta = useMemo(
    () => (selectedState ? getStateMeta(selectedState) : null),
    [selectedState]
  );

  // Update document title dynamically
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = activeStateMeta
      ? `${activeStateMeta.name} News - Latest State Updates | Vartiq`
      : 'States News - Bihar, UP, Jharkhand, Delhi & All Indian States | Vartiq';
  }, [activeStateMeta]);

  const handleSelectState = useCallback(
    (rawState: string) => {
      const normalized = normalizeStateSlug(rawState) || '';
      setSelectedState(normalized);
      router.replace(normalized ? `/states?state=${normalized}` : '/states', {
        scroll: true
      });
    },
    [router]
  );

  const handleLoadMoreStateNews = async () => {
    if (!selectedState || isLoadingMore || page >= totalPages) return;
    try {
      setIsLoadingMore(true);
      const nextPage = page + 1;
      const res = await articleService.getArticles({
        state: selectedState,
        status: 'PUBLISHED',
        page: nextPage,
        limit: 10,
        sortBy: 'publishedAt',
        sortOrder: 'desc'
      });
      if (res.articles && res.articles.length > 0) {
        setStateArticles((prev) => [...prev, ...res.articles]);
        setPage(nextPage);
        setTotalPages(res.pagination?.totalPages || totalPages);
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  const leadArticle = stateArticles[0] || null;
  const remainingStateArticles = stateArticles.slice(1);
  const isBusy = selectedState ? isLoadingStateList : isLoadingOverview;

  return (
    <main className="min-h-screen flex flex-col bg-jagran-bg dark:bg-brand-dark-bg text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'States News',
                item: `${SITE_URL}/states`
              }
            ]
          })
        }}
      />

      <Header
        onOpenSearch={() => setIsSearchOpen(true)}
        activeCategory="states"
        onSelectCategory={(catSlug) => {
          if (catSlug === 'states') {
            handleSelectState('');
          } else {
            router.push(
              catSlug === 'all' ? '/' : catSlug === 'videos' ? '/videos' : `/${catSlug}`
            );
          }
        }}
      />

      <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-8 lg:px-10 py-4 sm:py-6 flex-1 space-y-6 min-w-0">
        {/* Top States Navigation & State Dropdown Header */}
        <section className="bg-white dark:bg-brand-dark-card rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="hidden sm:flex items-center space-x-2 text-xs text-slate-500 font-medium">
                <Link
                  href="/"
                  className="hover:text-jagran-red flex items-center space-x-1"
                  title="Home"
                >
                  <Home className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                </Link>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => handleSelectState('')}
                  className="uppercase text-jagran-red font-extrabold tracking-wider hover:underline cursor-pointer"
                >
                  STATES
                </button>
                {activeStateMeta && (
                  <>
                    <span>/</span>
                    <span className="uppercase font-bold text-slate-700 dark:text-slate-300">
                      {activeStateMeta.name}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-1.5 h-6 bg-jagran-red rounded-full inline-block shrink-0" />
                <h1 className="text-xl sm:text-2xl font-black font-serif text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                  <span>
                    {activeStateMeta ? `${activeStateMeta.name} News` : 'States News'}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-jagran-red">
                    {activeStateMeta ? `(${activeStateMeta.hindiName})` : '• राज्य समाचार'}
                  </span>
                </h1>
              </div>
            </div>

            {/* Top State Selector DDL (All 28 States + 8 UTs) */}
            <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto">
              <label
                htmlFor="state-filter-ddl"
                className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5 text-jagran-red" />
                <span>Select State:</span>
              </label>
              <select
                id="state-filter-ddl"
                value={selectedState}
                onChange={(e) => handleSelectState(e.target.value)}
                className="flex-1 md:w-64 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-jagran-red cursor-pointer"
              >
                <StateOptionGroups
                  emptyLabel="All States (Overview)"
                  states={statesCatalog}
                />
              </select>
            </div>
          </div>

          {/* Quick State Buttons Row (All States + Featured States) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => handleSelectState('')}
              className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-bold transition-all border cursor-pointer ${
                selectedState === ''
                  ? 'bg-jagran-red text-white border-jagran-red shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-jagran-red/50 hover:text-jagran-red'
              }`}
            >
              All States
            </button>

            {FEATURED_INDIAN_STATES.map((st) => {
              const isSelected = selectedState === st.slug;
              return (
                <button
                  key={st.slug}
                  type="button"
                  onClick={() => handleSelectState(st.slug)}
                  className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-bold transition-all border cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-jagran-red text-white border-jagran-red shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-jagran-red/50 hover:text-jagran-red'
                  }`}
                >
                  {st.name}
                </button>
              );
            })}
          </div>
        </section>

        {isBusy ? (
          <StatesLoadingSkeleton />
        ) : (
          <div className="w-full min-w-0 max-w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Main Content Column (8 Cols) */}
            <div className="w-full min-w-0 lg:col-span-8 space-y-8">
              {selectedState === '' ? (
                /* MODE A: ALL ACTIVE STATES OVERVIEW (4-5 latest articles per active state) */
                sections.length === 0 ? (
                  <div className="bg-white dark:bg-brand-dark-card rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                    <Newspaper className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                    <h2 className="text-lg font-black font-serif text-slate-800 dark:text-white">
                      No State News Published Yet
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Articles tagged with Indian States from the Admin or Reporter desk will
                      automatically appear here grouped by state (4–5 latest updates per state).
                    </p>
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-jagran-red text-white text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors"
                    >
                      <span>Browse Latest News</span>
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : (
                  sections.map((section) => {
                    const topStory = section.articles[0];
                    const subStories = section.articles.slice(1, 5);
                    if (!topStory) return null;
                    const top = getDisplayFields(topStory, t);

                    return (
                      <section
                        key={section.state}
                        className="bg-white dark:bg-brand-dark-card rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4"
                      >
                        {/* State Section Header */}
                        <div className="flex items-center justify-between gap-3 border-b-2 border-slate-100 dark:border-slate-800 pb-3">
                          <button
                            type="button"
                            onClick={() => handleSelectState(section.state)}
                            className="flex items-center gap-2.5 group cursor-pointer text-left"
                          >
                            <span className="w-1.5 h-5 bg-jagran-red rounded-full shrink-0" />
                            <h2 className="text-base sm:text-xl font-black font-serif text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors">
                              {section.name}
                            </h2>
                            <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
                              ({section.hindiName})
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectState(section.state)}
                            className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-jagran-red hover:underline shrink-0 cursor-pointer"
                          >
                            <span>View All ({section.total})</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Story #1 Featured in State */}
                        <Link
                          href={top.href}
                          className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center group pb-4 border-b border-slate-100 dark:border-slate-800"
                        >
                          <div className="md:col-span-5 aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 relative">
                            <img
                              src={top.imageUrl}
                              alt={top.title}
                              onError={handleImgError}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <VideoThumbnailOverlay hasVideo={top.hasVideo} variant="card" />
                          </div>
                          <div className="md:col-span-7 space-y-2 min-w-0">
                            <span className="inline-block text-[10px] font-black uppercase tracking-wider text-jagran-red">
                              {top.categoryLabel}
                            </span>
                            <h3 className="text-base sm:text-xl font-black font-serif text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug line-clamp-3">
                              {top.title}
                            </h3>
                            {top.summary && (
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                {top.summary}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium pt-0.5">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{top.timeAgo}</span>
                            </div>
                          </div>
                        </Link>

                        {/* Stories #2 to #5 in State */}
                        {subStories.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            {subStories.map((story) => {
                              const item = getDisplayFields(story, t);
                              return (
                                <Link
                                  key={story.id}
                                  href={item.href}
                                  className="flex items-start gap-3 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-all group"
                                >
                                  <div className="w-24 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200/70 dark:border-slate-700 relative">
                                    <img
                                      src={item.imageUrl}
                                      alt={item.title}
                                      onError={handleImgError}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                    <VideoThumbnailOverlay hasVideo={item.hasVideo} variant="thumb" />
                                  </div>
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <span className="text-[10px] font-black uppercase text-jagran-red tracking-wider block truncate">
                                      {item.categoryLabel}
                                    </span>
                                    <h4 className="text-xs sm:text-[13px] font-bold font-serif text-slate-900 dark:text-slate-100 group-hover:text-jagran-red transition-colors leading-snug line-clamp-2">
                                      {item.title}
                                    </h4>
                                    <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      <span>{item.timeAgo}</span>
                                    </span>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })
                )
              ) : (
                /* MODE B: SINGLE SELECTED STATE FILTERED FEED */
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleSelectState('')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-jagran-red cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>All States Overview</span>
                    </button>
                    <span className="text-xs font-bold text-slate-500">
                      {totalForState} {totalForState === 1 ? 'Story' : 'Stories'}
                    </span>
                  </div>

                  {!leadArticle ? (
                    <div className="py-12 px-5 text-center rounded-2xl bg-white dark:bg-brand-dark-card border border-slate-200 dark:border-slate-800 space-y-3">
                      <MapPin className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                      <h2 className="text-base sm:text-lg font-black font-serif text-slate-800 dark:text-white">
                        No news published for {activeStateMeta?.name || selectedState} yet
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        Select another state from the dropdown above or return to the active States overview.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectState('')}
                        className="px-5 py-2 bg-jagran-red text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors cursor-pointer"
                      >
                        Show Active States
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Single State Lead Card */}
                      {(() => {
                        const lead = getDisplayFields(leadArticle, t);
                        return (
                          <Link
                            href={lead.href}
                            className="block w-full bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-md transition-all group"
                          >
                            <div className="aspect-[16/9] bg-slate-900 overflow-hidden relative">
                              <img
                                src={lead.imageUrl}
                                alt={lead.title}
                                onError={handleImgError}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                              <span className="absolute top-3 left-3 bg-jagran-red text-white text-xs font-bold px-3 py-1 rounded shadow uppercase tracking-wide">
                                {lead.categoryLabel}
                              </span>
                              <VideoThumbnailOverlay hasVideo={lead.hasVideo} variant="hero" />
                            </div>
                            <div className="p-4 sm:p-6 space-y-2.5 sm:space-y-3">
                              <h2 className="text-base sm:text-2xl font-black text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug sm:leading-tight font-serif break-words">
                                {lead.title}
                              </h2>
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 break-words">
                                {lead.summary}
                              </p>
                              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                                <span className="flex items-center space-x-1">
                                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{lead.timeAgo}</span>
                                </span>
                                <span className="font-semibold text-jagran-red group-hover:underline flex items-center space-x-1">
                                  <span>Read Full Story</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })()}

                      {/* Remaining Stacked Feed Cards */}
                      {remainingStateArticles.length > 0 && (
                        <div className="space-y-3.5">
                          <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
                              More {activeStateMeta?.name} Updates
                            </h3>
                          </div>

                          {remainingStateArticles.map((art) => {
                            const item = getDisplayFields(art, t);
                            return (
                              <Link
                                key={art.id}
                                href={item.href}
                                className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 shadow-xs hover:shadow-md transition-all group flex flex-row items-center gap-3 sm:gap-4"
                              >
                                <div className="w-28 h-20 sm:w-44 sm:h-28 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200/80 dark:border-slate-700 relative">
                                  <img
                                    src={item.imageUrl}
                                    alt={item.title}
                                    onError={handleImgError}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />
                                  <VideoThumbnailOverlay hasVideo={item.hasVideo} variant="thumb" />
                                </div>
                                <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-2">
                                  <span className="text-[10px] sm:text-xs font-black uppercase text-jagran-red tracking-wider block">
                                    {item.categoryLabel}
                                  </span>
                                  <h4 className="text-xs sm:text-base font-bold font-serif text-slate-900 dark:text-white group-hover:text-jagran-red transition-colors leading-snug line-clamp-2 sm:line-clamp-3">
                                    {item.title}
                                  </h4>
                                  <div className="flex items-center space-x-2 text-[10px] sm:text-xs text-slate-400 font-medium">
                                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span>{item.timeAgo}</span>
                                  </div>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )}

                      {page < totalPages && (
                        <div className="pt-2 text-center">
                          <button
                            type="button"
                            onClick={handleLoadMoreStateNews}
                            disabled={isLoadingMore}
                            className="px-8 py-3 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold text-xs uppercase tracking-wider rounded-xl border border-slate-300 dark:border-slate-700 hover:border-jagran-red hover:text-jagran-red shadow-sm hover:shadow transition-all group inline-flex items-center space-x-2 disabled:opacity-60 cursor-pointer"
                          >
                            {isLoadingMore ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin text-jagran-red" />
                                <span>Loading More News...</span>
                              </>
                            ) : (
                              <>
                                <span>Load More News</span>
                                <ChevronRight className="w-4 h-4 text-jagran-red group-hover:translate-x-1 transition-transform" />
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Sticky Sidebar (4 Cols) */}
            <aside className="hidden lg:block w-full min-w-0 lg:col-span-4 space-y-6 lg:sticky lg:top-24 self-start">
              {/* Quick Active States Coverage Card */}
              {sections.length > 0 && (
                <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                  <div className="border-b-2 border-jagran-red pb-1.5">
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-jagran-red" />
                      <span>ACTIVE STATES</span>
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sections.map((sec) => {
                      const active = selectedState === sec.state;
                      return (
                        <button
                          key={`side-${sec.state}`}
                          type="button"
                          onClick={() => handleSelectState(sec.state)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-jagran-red text-white border-jagran-red'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-jagran-red hover:text-jagran-red'
                          }`}
                        >
                          {sec.name} ({sec.total})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TOP NEWS 1 to 5 Sidebar */}
              <div className="bg-white dark:bg-brand-dark-card rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
                <div className="flex items-center justify-between border-b-2 border-jagran-red pb-1">
                  <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center space-x-1.5">
                    <TrendingUp className="w-4 h-4 text-jagran-red" />
                    <span>TOP NEWS</span>
                  </h3>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topNewsArticles.map((art, idx) => {
                    const item = getDisplayFields(art, t);
                    return (
                      <Link
                        key={art.id}
                        href={item.href}
                        className="py-2.5 first:pt-0 last:pb-0 flex space-x-2.5 items-start group"
                      >
                        <span className="font-sans font-black text-lg text-jagran-red/70 group-hover:text-jagran-red transition-colors w-4 shrink-0 leading-none">
                          {idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <span className="text-[10px] sm:text-xs font-black uppercase text-jagran-red block mb-0.5">
                            {item.categoryLabel}
                          </span>
                          <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 group-hover:text-jagran-red transition-colors leading-snug line-clamp-2">
                            {item.title}
                          </h4>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <Footer />
    </main>
  );
}

export default function StatesPage() {
  return (
    <Suspense fallback={<StatesLoadingSkeleton />}>
      <StatesHubContent />
    </Suspense>
  );
}
