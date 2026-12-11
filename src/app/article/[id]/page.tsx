import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import NotFound from '@/app/not-found';
import { API_BASE_URL } from '@/config/env';
import { stripHtml } from '@/utils/textUtils';
import { PRODUCTION_CANONICAL_ORIGIN, getArticleCanonicalUrl, getSafeMediaUrl } from '@/utils/seoUtils';
import ArticleClientView from '@/components/article/ArticleClientView';
import { ArticleData } from '@/services/articleService';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Deduplicated server-side article fetcher via React cache()
const getArticle = cache(async (idOrSlug: string): Promise<ArticleData | null> => {
  if (!idOrSlug) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/articles/${idOrSlug}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data || null;
  } catch (err) {
    console.error('Failed to fetch article on server:', err);
    return null;
  }
});

const getRelatedArticles = cache(async (category: string | undefined, excludeId: string, excludeSlug: string) => {
  try {
    const qs = category ? `?category=${encodeURIComponent(category.toLowerCase())}&limit=6` : '?limit=6';
    const res = await fetch(`${API_BASE_URL}/articles${qs}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list: ArticleData[] = json?.data?.articles || [];
    return list
      .filter((a) => a.id !== excludeId && a.slug !== excludeSlug)
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, 3)
      .map((a) => ({
        id: a.slug || a.id,
        title: a.title,
        category: a.category,
        imageUrl: a.featuredImage || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
        publishedAt: a.publishedAt,
      }));
  } catch {
    return [];
  }
});

const getTopNewsSidebar = cache(async () => {
  try {
    const res = await fetch(`${API_BASE_URL}/articles?isTrending=true&limit=5`, {
      next: { revalidate: 60 },
    });
    if (res.ok) {
      const json = await res.json();
      const list: ArticleData[] = json?.data?.articles || [];
      if (list.length > 0) {
        return list.slice(0, 5).map((a) => ({
          id: a.slug || a.id,
          title: a.title,
          category: a.category,
        }));
      }
    }
    const recentRes = await fetch(`${API_BASE_URL}/articles?limit=5&sortBy=publishedAt&sortOrder=desc`, {
      next: { revalidate: 60 },
    });
    if (!recentRes.ok) return [];
    const recentJson = await recentRes.json();
    const recentList: ArticleData[] = recentJson?.data?.articles || [];
    return recentList.slice(0, 5).map((a) => ({
      id: a.slug || a.id,
      title: a.title,
      category: a.category,
    }));
  } catch {
    return [];
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const article = await getArticle(id);

  if (!article) {
    return {
      title: 'Article Not Found | Vartiq',
      description: 'The requested article could not be found.',
      robots: { index: false, follow: false },
    };
  }

  const cleanTitle = stripHtml(article.metaTitle || article.title);
  const cleanDesc =
    stripHtml(article.metaDescription || article.subHeadline || '') ||
    stripHtml(article.content || '').slice(0, 160);
  const canonicalUrl = getArticleCanonicalUrl(article);
  const isIndexable = article.isIndexed !== false;
  const safeImage = getSafeMediaUrl(article.featuredImage);

  return {
    title: cleanTitle,
    description: cleanDesc,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: cleanTitle,
      description: cleanDesc,
      url: canonicalUrl,
      siteName: 'Vartiq',
      locale: 'hi_IN',
      type: 'article',
      publishedTime: article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined,
      modifiedTime: (article.updatedAt || article.publishedAt)
        ? new Date(article.updatedAt || article.publishedAt).toISOString()
        : undefined,
      images: safeImage ? [{ url: safeImage, alt: cleanTitle }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: cleanTitle,
      description: cleanDesc,
      images: safeImage ? [safeImage] : undefined,
    },
    robots: isIndexable
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        }
      : {
          index: false,
          follow: true,
        },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { id } = await params;
  const article = await getArticle(id);

  if (!article) {
    return <NotFound />;
  }

  const [relatedRes, topNewsRes] = await Promise.allSettled([
    getRelatedArticles(article.category, article.id, article.slug),
    getTopNewsSidebar(),
  ]);
  const initialRelated = relatedRes.status === 'fulfilled' ? relatedRes.value : [];
  const initialTopNews = topNewsRes.status === 'fulfilled' ? topNewsRes.value : [];

  const canonicalUrl = getArticleCanonicalUrl(article);
  const cleanTitle = stripHtml(article.metaTitle || article.title);
  const cleanDesc =
    stripHtml(article.metaDescription || article.subHeadline || '') ||
    stripHtml(article.content || '').slice(0, 160);
  const safeImage = getSafeMediaUrl(article.featuredImage);

  // Authoritative NewsArticle JSON-LD schema with real available article data
  const newsArticleSchema = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    'mainEntityOfPage': {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
    'headline': cleanTitle,
    'description': cleanDesc,
    'image': safeImage ? [safeImage] : undefined,
    'datePublished': article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined,
    'dateModified': (article.updatedAt || article.publishedAt)
      ? new Date(article.updatedAt || article.publishedAt).toISOString()
      : undefined,
    'author': [
      {
        '@type': 'Person',
        'name': stripHtml(article.authorName || 'News Desk'),
      },
    ],
    'publisher': {
      '@type': 'NewsMediaOrganization',
      'name': 'Vartiq',
      'url': PRODUCTION_CANONICAL_ORIGIN,
      'logo': {
        '@type': 'ImageObject',
        'url': `${PRODUCTION_CANONICAL_ORIGIN}/vartiq-icon.png`,
      },
    },
  };

  // Safe JSON-LD serialization: escapes '<' to prevent script breakout
  const safeJsonLd = JSON.stringify(newsArticleSchema).replace(/</g, '\\u003c');

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd }}
      />
      <ArticleClientView
        initialArticle={article}
        initialRelated={initialRelated}
        initialTopNews={initialTopNews}
      />
    </>
  );
}
