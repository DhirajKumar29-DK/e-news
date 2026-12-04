import type { Metadata } from 'next';
import { API_BASE_URL } from '@/config/env';
import { PRODUCTION_CANONICAL_ORIGIN } from '@/utils/seoUtils';
import HomeClientView from '@/components/home/HomeClientView';
import type { HomeArticlesResponse } from '@/services/articleService';
import type { CategoryData } from '@/services/categoryService';

// ISR: Pre-render homepage on the server and refresh in the background every 60 seconds
export const revalidate = 60;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  try {
    const res = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as T | null;
  } catch {
    return null;
  }
}

export const metadata: Metadata = {
  title: 'Vartiq | Latest News, India & World Updates',
  description: 'Stay ahead with Vartiq. Trusted breaking news from India and the world covering politics, cricket, business, tech, and entertainment.',
  alternates: {
    canonical: PRODUCTION_CANONICAL_ORIGIN,
  },
  openGraph: {
    title: 'Vartiq | Latest News, India & World Updates',
    description: 'Stay ahead with Vartiq. Trusted breaking news from India and the world covering politics, cricket, business, tech, and entertainment.',
    url: PRODUCTION_CANONICAL_ORIGIN,
    siteName: 'Vartiq',
    locale: 'hi_IN',
    type: 'website',
  },
};

export default async function HomePage() {
  const [initialHomeData, initialCategories] = await Promise.all([
    fetchJsonWithTimeout<HomeArticlesResponse>(`${API_BASE_URL}/articles/home`),
    fetchJsonWithTimeout<CategoryData[]>(`${API_BASE_URL}/categories`),
  ]);

  return (
    <HomeClientView
      initialHomeData={initialHomeData}
      initialCategories={Array.isArray(initialCategories) ? initialCategories : []}
    />
  );
}
