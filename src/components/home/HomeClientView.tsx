'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Header, Footer, SearchModal, AdSlot } from '@/components/common';
import {
  HeroSection,
  SplitSection,
  GridSection,
  ExplainerSection,
  HoroscopeSection,
  VideosDarkSection
} from '@/components/home';
import { articleService, HomeArticlesResponse, ArticleData } from '@/services/articleService';
import { categoryService, CategoryData } from '@/services/categoryService';
import { AdSlotType } from '@/services/adService';
import { formatTimeAgo } from '@/utils/timeAgo';
import { stripHtml, getArticleSummary } from '@/utils/textUtils';
import { resolveMediaUrl } from '@/utils/videoThumbnail';
import { ChevronUp } from 'lucide-react';

interface HomeClientViewProps {
  initialHomeData?: HomeArticlesResponse | null;
  initialCategories?: CategoryData[];
}

function buildHomeArticleIndex(hData: HomeArticlesResponse | null) {
  const map: Record<string, ArticleData[]> = {};
  const list: ArticleData[] = [];
  if (!hData) return { map, list };

  const seenIds = new Set<string>();
  const pushArticle = (art?: ArticleData | null) => {
    if (!art || !(art.id || art.slug)) return;
    const uid = String(art.id || art.slug);
    if (!seenIds.has(uid)) {
      seenIds.add(uid);
      list.push(art);
    }
    const rawKey = String(art.category || '').toLowerCase().trim();
    if (!rawKey) return;
    if (!map[rawKey]) map[rawKey] = [];
    if (!map[rawKey].some((existing) => String(existing.id || existing.slug) === uid)) {
      map[rawKey].push(art);
    }
  };

  (hData.recentArticles || []).forEach(pushArticle);
  Object.values(hData.categories || {}).forEach((arr) => {
    if (Array.isArray(arr)) arr.forEach(pushArticle);
  });
  pushArticle(hData.leadStory);
  (hData.subLeads || []).forEach(pushArticle);
  (hData.trending || []).forEach(pushArticle);
  (hData.quickHighlights || []).forEach(pushArticle);

  const byDateDesc = (a: ArticleData, b: ArticleData) =>
    new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime();

  Object.keys(map).forEach((cat) => {
    map[cat].sort(byDateDesc);
  });
  list.sort(byDateDesc);

  const mergeAliasPair = (k1: string, k2: string) => {
    if (!map[k1] && !map[k2]) return;
    const dedup = new Map<string, ArticleData>();
    [...(map[k1] || []), ...(map[k2] || [])].forEach((art) => {
      const uid = String(art.id || art.slug);
      if (!dedup.has(uid)) dedup.set(uid, art);
    });
    const combined = Array.from(dedup.values()).sort(byDateDesc);
    map[k1] = combined;
    map[k2] = combined;
  };

  mergeAliasPair('india', 'national');
  mergeAliasPair('world', 'global');

  return { map, list };
}

export default function HomeClientView({
  initialHomeData = null,
  initialCategories = []
}: HomeClientViewProps) {
  const router = useRouter();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [homeData, setHomeData] = useState<HomeArticlesResponse | null>(initialHomeData);
  const initialIndex = React.useMemo(() => buildHomeArticleIndex(initialHomeData), [initialHomeData]);
  const [allArticlesMap, setAllArticlesMap] = useState<Record<string, ArticleData[]>>(initialIndex.map);
  const [allArticlesList, setAllArticlesList] = useState<ArticleData[]>(initialIndex.list);
  const [categories, setCategories] = useState<CategoryData[]>(initialCategories);
  const [, setTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Scroll listener for floating Back To Top button
  useEffect(() => {
    const handleScroll = () => {
      if (typeof window !== 'undefined') {
        setShowBackToTop(window.scrollY > 280);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    // 1. Seed or fetch categories without blocking initial SSR paint
    if (initialCategories.length > 0) {
      categoryService.setCache(initialCategories);
    } else {
      const cached = categoryService.getCachedCategories();
      if (cached.length > 0) setCategories(cached);
      categoryService.getCategories().then(cats => {
        if (cats.length > 0) setCategories(cats);
      });
    }

    // 2. If SSR data wasn't available at build/request time, fall back to a single home fetch
    if (!initialHomeData) {
      articleService.getHomeArticles()
        .then((hData) => {
          setHomeData(hData);
          const idx = buildHomeArticleIndex(hData);
          setAllArticlesMap(idx.map);
          setAllArticlesList(idx.list);
        })
        .catch(err => console.error('Failed to load home articles:', err));
    }

    // Auto-update relative time stamps every 60 seconds
    const interval = setInterval(() => {
      setTick(prev => prev + 1);
    }, 60000);

    // Real-time listener when admin reorders or toggles showOnHome in CategoryManagerModal
    const handleCategoryUpdate = (e: any) => {
      if (e?.detail && Array.isArray(e.detail)) {
        setCategories(e.detail);
      } else {
        categoryService.getCategories().then(cats => {
          if (cats && cats.length > 0) setCategories(cats);
        });
      }
    };
    window.addEventListener('categories_changed', handleCategoryUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener('categories_changed', handleCategoryUpdate);
    };
  }, [initialCategories, initialHomeData]);

  const handleSelectCategory = (slug: string) => {
    if (slug === 'all') {
      setSelectedCategory('all');
    } else if (slug === 'videos') {
      router.push('/videos');
    } else if (slug === 'cricket') {
      router.push('/cricket');
    } else {
      router.push(`/${slug}`);
    }
  };

  // Robust multi-key lookup: allArticlesMap + homeData.categories + category aliases
  const resolveArticleList = (catKey: string): ArticleData[] => {
    const key = catKey.toLowerCase().trim();
    const altKey =
      key === 'world' ? 'global' :
        key === 'global' ? 'world' :
          key === 'national' ? 'india' :
            key === 'india' ? 'national' : null;

    const matchedCat = categories.find(c => c.slug.toLowerCase() === key);
    const catNameKey = matchedCat ? matchedCat.name.toLowerCase().trim() : null;

    const candidates: ArticleData[] = [
      ...(allArticlesMap[key] || []),
      ...(altKey && allArticlesMap[altKey] ? allArticlesMap[altKey] : []),
      ...(catNameKey && allArticlesMap[catNameKey] ? allArticlesMap[catNameKey] : []),
      ...(homeData?.categories?.[key] || []),
      ...(altKey && homeData?.categories?.[altKey] ? homeData.categories[altKey] : [])
    ];

    // Deduplicate by id / slug
    const seen = new Set<string>();
    const deduplicated: ArticleData[] = [];
    for (const art of candidates) {
      if (art && (art.id || art.slug)) {
        const idKey = art.id || art.slug;
        if (!seen.has(idKey)) {
          seen.add(idKey);
          deduplicated.push(art);
        }
      }
    }

    return deduplicated;
  };

  const getCategoryGridItems = (catKey: string) => {
    const list = resolveArticleList(catKey);
    if (list && list.length > 0) {
      return list.slice(0, 7).map(a => ({
        id: a.slug || a.id,
        category: a.category.toUpperCase(),
        title: stripHtml(a.title),
        summary: getArticleSummary(a, 140),
        imageUrl: resolveMediaUrl(a.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
        hasVideo: Boolean(a.featuredVideo),
        timeAgo: formatTimeAgo(a.publishedAt || a.createdAt),
        readTime: { en: `${a.readTimeMinutes || 3} min read`, hi: `${a.readTimeMinutes || 3} मिनट पढ़ें` }
      }));
    }
    return [];
  };

  const getCategorySplitItems = (catKey: string) => {
    const list = resolveArticleList(catKey);
    if (list && list.length > 0) {
      const lead = list[0];
      const rest = list.slice(1, 7);
      return {
        lead: {
          id: lead.slug || lead.id,
          category: lead.category.toUpperCase(),
          title: stripHtml(lead.title),
          summary: getArticleSummary(lead, 180),
          imageUrl: resolveMediaUrl(lead.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
          hasVideo: Boolean(lead.featuredVideo),
          timeAgo: formatTimeAgo(lead.publishedAt || lead.createdAt),
          readTime: { en: `${lead.readTimeMinutes || 3} min read`, hi: `${lead.readTimeMinutes || 3} मिनट पढ़ें` }
        },
        grid: rest.map(r => ({
          id: r.slug || r.id,
          category: r.category.toUpperCase(),
          title: stripHtml(r.title),
          imageUrl: resolveMediaUrl(r.featuredImage) || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
          hasVideo: Boolean(r.featuredVideo),
          timeAgo: formatTimeAgo(r.publishedAt || r.createdAt),
          readTime: { en: `${r.readTimeMinutes || 3} min read`, hi: `${r.readTimeMinutes || 3} मिनट पढ़ें` }
        }))
      };
    }
    return { lead: null, grid: [] };
  };

  // Dynamic Section Renderer: Chooses the optimal layout based on category type
  const renderCategorySection = (cat: CategoryData) => {
    const slug = cat.slug.toLowerCase().trim();
    const name = cat.name.toUpperCase();

    // 1. Horoscope Special Section
    if (slug === 'horoscope' || slug === 'rashifal') {
      return <HoroscopeSection key={cat.id || slug} />;
    }

    // 2. Explainer Special Section
    const isExplainer =
      slug === 'explainer' ||
      slug === 'explainers' ||
      slug.includes('explain') ||
      name.toLowerCase().includes('explain') ||
      cat.id === '17b7c935-e567-4e20-a17c-88b808719b9b';

    if (isExplainer) {
      const candidates = [
        ...getCategoryGridItems(slug),
        ...getCategoryGridItems('explainer')
      ];
      const seen = new Set<string>();
      const explainerItems = candidates.filter(item => {
        if (!item || !item.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });

      if (explainerItems.length > 0) {
        return (
          <ExplainerSection
            key={cat.id || slug}
            title={cat.name}
            categorySlug={slug}
            items={explainerItems}
          />
        );
      }
      return null;
    }

    // 3. Split Layout (50/50: 1 Lead Story + 4 Cards = 5 Cards)
    const isSplitCandidate = ['entertainment', 'cricket', 'education', 'india', 'national'].includes(slug);
    if (isSplitCandidate) {
      const splitItems = getCategorySplitItems(slug);
      if (splitItems.lead) {
        return (
          <SplitSection
            key={cat.id || slug}
            title={name}
            categorySlug={slug}
            leadItem={splitItems.lead}
            gridItems={splitItems.grid}
          />
        );
      }
    }

    // 4. Grid Layout (4-Column Horizontal Cards)
    const gridItems = getCategoryGridItems(slug);
    if (gridItems.length > 0) {
      return (
        <GridSection
          key={cat.id || slug}
          title={name}
          categorySlug={slug}
          items={gridItems}
        />
      );
    }

    return null;
  };

  const dynamicHomeCategories = categories
    .filter(c =>
      c.isActive &&
      c.showOnHome !== false &&
      c.slug !== 'all' &&
      c.slug !== 'latest' &&
      c.slug !== 'videos' &&
      c.slug !== 'video'
    )
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

  const finalHomeSections: React.ReactNode[] = [];
  let dynamicCursor = 0;
  const targetTotalSlots = dynamicHomeCategories.length + 1;

  for (let slot = 1; slot <= targetTotalSlots; slot++) {
    if (slot === 9) {
      finalHomeSections.push(
        <React.Fragment key="fixed-slot-9-videos-wrapper">
          <AdSlot slot="HOMEPAGE_BEFORE_VIDEOS" className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10" />
          <VideosDarkSection key="fixed-slot-9-videos" />
        </React.Fragment>
      );
    } else {
      if (dynamicCursor < dynamicHomeCategories.length) {
        const cat = dynamicHomeCategories[dynamicCursor];
        const sectionIndex = dynamicCursor + 1;
        const node = renderCategorySection(cat);
        if (node) {
          finalHomeSections.push(
            <React.Fragment key={cat.id || `home-sec-${sectionIndex}`}>
              {node}
              <AdSlot slot={`HOMEPAGE_SECTION_${sectionIndex}` as AdSlotType} className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10" />
            </React.Fragment>
          );
        }
        dynamicCursor++;
      }
    }
  }

  while (dynamicCursor < dynamicHomeCategories.length) {
    const cat = dynamicHomeCategories[dynamicCursor];
    const sectionIndex = dynamicCursor + 1;
    const node = renderCategorySection(cat);
    if (node) {
      finalHomeSections.push(
        <React.Fragment key={cat.id || `home-sec-${sectionIndex}`}>
          {node}
          <AdSlot slot={`HOMEPAGE_SECTION_${sectionIndex}` as AdSlotType} className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10" />
        </React.Fragment>
      );
    }
    dynamicCursor++;
  }

  return (
    <main className="min-h-screen flex flex-col bg-jagran-bg dark:bg-brand-dark-bg text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">

      {/* Accessible & SEO-Optimized Semantic H1 Heading */}
      <h1 className="sr-only">Vartiq - ताज़ा समाचार, ब्रेकिंग न्यूज़ और मुख्य खबरें | Latest News, India &amp; World Updates</h1>

      {/* 1. Header & Navigation */}
      <Header
        onOpenSearch={() => setIsSearchOpen(true)}
        activeCategory={selectedCategory}
        onSelectCategory={handleSelectCategory}
      />

      {/* Top Banner Advertisement Slot */}
      <AdSlot slot="HOMEPAGE_TOP" className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10" />

      {/* 2. Hero / Top News Section (3-Column Layout with skeleton loader) */}
      <HeroSection dynamicData={homeData} allArticles={allArticlesList} />

      {/* 3. DYNAMIC HOMEPAGE SECTIONS WITH BETWEEN-SECTION AD SLOTS */}
      {finalHomeSections}

      {/* Advertisement Slot Above Footer */}
      <AdSlot slot="HOMEPAGE_BOTTOM" className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10" />

      {/* 4. Vartiq Dark Footer */}
      <Footer />

      {/* Floating Back To Top Button on Mobile & Desktop */}
      {showBackToTop && (
        <button
          type="button"
          onClick={scrollToTop}
          className="fixed bottom-20 md:bottom-8 right-4 md:right-8 z-40 w-11 h-11 md:w-12 md:h-12 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-2xl flex items-center justify-center transition-all duration-300 animate-in fade-in zoom-in-90 cursor-pointer border-2 border-white/40 active:scale-95"
          title="Back to Top"
          aria-label="Back to Top"
        >
          <ChevronUp className="w-6 h-6 stroke-[2.5]" />
        </button>
      )}

      {/* Search Overlay Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />

    </main>
  );
}
