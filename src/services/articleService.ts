import { API_BASE_URL } from '@/config/env';
import { apiRequest } from './api';

export type ArticleStatusType =
  | 'PUBLISHED'
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PENDING_REVIEW'
  | 'NEEDS_REVISION'
  | 'APPROVED'
  | 'REJECTED'
  | 'UNPUBLISHED'
  | string;

export interface ArticleData {
  id: string;
  title: string;
  slug: string;
  subHeadline?: string | null;
  content?: string;
  category: string;
  subCategory?: string | null;
  state?: string | null;
  featuredImage?: string | null;
  featuredVideo?: string | null;
  imageUrl?: string | null;
  imageCaption?: string | null;
  caption?: string | null;
  summary?: string | null;
  author?: string | null;
  authorName: string;
  authorAvatar?: string | null;
  bulletPoints?: string | null; // JSON string or string
  tags?: string | null;
  isLeadStory: boolean;
  isTrending: boolean;
  status: ArticleStatusType;
  viewsCount: number;
  likesCount: number;
  readTimeMinutes: number;
  publishedAt: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  // Reporter & Editorial Workflow Fields
  reporterId?: string | null;
  adminFeedback?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  isAiAggregated?: boolean;
  sourceType?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  verificationStatus?: string | null;
  credibilityScore?: number | null;
  verificationNotes?: string | null;
  scheduledPublishAt?: string | null;
  clusterId?: string | null;
  reporter?: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    city?: string | null;
    district?: string | null;
    state?: string | null;
    profileImage?: string | null;
    idProofUrl?: string | null;
  } | null;
  // SEO Metadata Fields
  metaTitle?: string | null;
  metaDescription?: string | null;
  metaKeywords?: string | null;
  canonicalUrl?: string | null;
  isIndexed?: boolean;
}

export interface ArticlesQuery {
  category?: string;
  subCategory?: string;
  state?: string;
  status?: string;
  search?: string;
  isLeadStory?: boolean;
  isTrending?: boolean;
  reporterId?: string;
  reviewQueue?: boolean | string;
  excludeUnreviewed?: boolean | string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ArticlesResponse {
  articles: ArticleData[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ReviewQueueResponse {
  articles: ArticleData[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  counts: {
    pendingReview: number;
    needsRevision: number;
    rejected?: number;
    scheduled?: number;
    aiDraftsPending?: number;
    total?: number;
  };
}

export interface HomeArticlesResponse {
  leadStory: ArticleData | null;
  subLeads: ArticleData[];
  quickHighlights: ArticleData[];
  trending: ArticleData[];
  categories: Record<string, ArticleData[]>;
  recentArticles?: ArticleData[];
}

export interface StateCatalogItem {
  slug: string;
  name: string;
  hindiName: string;
  featured: boolean;
  order: number;
}

export interface StateFeedSection {
  state: string;
  name: string;
  hindiName: string;
  order: number;
  total: number;
  articles: ArticleData[];
}

export interface StatesFeedResponse {
  sections: StateFeedSection[];
  statesCatalog: StateCatalogItem[];
}

export type CreateArticleInput = Omit<Partial<ArticleData>, 'bulletPoints' | 'tags'> & {
  bulletPoints?: string[] | string | null;
  tags?: string[] | string | null;
  sendNotification?: boolean;
  sendPushNotification?: boolean;
};

function sanitizeArticlePayload(data: CreateArticleInput): Record<string, any> {
  const payload: Record<string, any> = { ...data };
  if (typeof payload.state !== 'undefined') {
    payload.state = payload.state ? String(payload.state).trim() : null;
  }
  if (typeof payload.featuredVideo !== 'undefined') {
    payload.featuredVideo = payload.featuredVideo ? String(payload.featuredVideo).trim() : null;
  }
  if (typeof payload.metaTitle !== 'undefined') {
    payload.metaTitle = payload.metaTitle ? String(payload.metaTitle).trim() : null;
  }
  if (typeof payload.metaDescription !== 'undefined') {
    payload.metaDescription = payload.metaDescription ? String(payload.metaDescription).trim() : null;
  }
  if (typeof payload.metaKeywords !== 'undefined') {
    payload.metaKeywords = payload.metaKeywords ? String(payload.metaKeywords).trim() : null;
  }
  if (typeof payload.canonicalUrl !== 'undefined') {
    payload.canonicalUrl = payload.canonicalUrl ? String(payload.canonicalUrl).trim() : null;
  }
  if (typeof payload.isIndexed !== 'undefined') {
    payload.isIndexed = Boolean(payload.isIndexed);
  }
  if (typeof payload.sendNotification !== 'undefined') {
    payload.sendNotification = Boolean(payload.sendNotification);
  }
  if (typeof payload.sendPushNotification !== 'undefined') {
    payload.sendPushNotification = Boolean(payload.sendPushNotification);
  }
  return payload;
}

async function uploadArticleMedia(
  endpoint: string,
  fieldName: string,
  file: File,
  fallbackErr: string
): Promise<Record<string, any>> {
  const formData = new FormData();
  formData.append(fieldName, file);

  let token = typeof window !== 'undefined' ? localStorage.getItem('reporter_token') : null;
  if (!token && typeof window !== 'undefined') {
    token = localStorage.getItem('admin_token');
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || API_BASE_URL;
  const res = await fetch(`${apiUrl}${endpoint}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || fallbackErr);
  }
  return data.data;
}

export const articleService = {
  // 1. Fetch Paginated Articles (supports status, category, reporterId, search)
  async getArticles(query: ArticlesQuery = {}): Promise<ArticlesResponse> {
    const params = new URLSearchParams();
    if (query.category) params.append('category', query.category);
    if (query.subCategory) params.append('subCategory', query.subCategory);
    if (query.state) params.append('state', query.state);
    if (query.status) params.append('status', query.status);
    if (query.search) params.append('search', query.search);
    if (query.reporterId) params.append('reporterId', query.reporterId);
    if (typeof query.reviewQueue !== 'undefined') params.append('reviewQueue', String(query.reviewQueue));
    if (typeof query.excludeUnreviewed !== 'undefined') params.append('excludeUnreviewed', String(query.excludeUnreviewed));
    if (typeof query.isLeadStory !== 'undefined') params.append('isLeadStory', String(query.isLeadStory));
    if (typeof query.isTrending !== 'undefined') params.append('isTrending', String(query.isTrending));
    if (query.page) params.append('page', String(query.page));
    if (query.limit) params.append('limit', String(query.limit));
    if (query.sortBy) params.append('sortBy', query.sortBy);
    if (query.sortOrder) params.append('sortOrder', query.sortOrder);

    const res = await apiRequest<{ success: boolean; data: ArticlesResponse }>(
      `/articles?${params.toString()}`
    );
    return res.data;
  },

  // 2. Fetch Homepage Aggregated Articles
  async getHomeArticles(): Promise<HomeArticlesResponse> {
    const res = await apiRequest<{ success: boolean; data: HomeArticlesResponse }>(
      '/articles/home'
    );
    return res.data;
  },

  // 2b. Fetch Grouped States News Feed (sections with active state news + full catalog)
  async getStatesFeed(limitPerState: number = 5): Promise<StatesFeedResponse> {
    const res = await apiRequest<{ success: boolean; data: StatesFeedResponse }>(
      `/articles/states-feed?limitPerState=${limitPerState}`
    );
    return res.data;
  },

  // 3. Fetch Single Article by ID or unique Slug
  async getArticleByIdOrSlug(idOrSlug: string): Promise<ArticleData> {
    const res = await apiRequest<{ success: boolean; data: ArticleData }>(
      `/articles/${encodeURIComponent(idOrSlug)}`
    );
    return res.data;
  },

  // 4. Create New Article (Admin or Reporter)
  async createArticle(data: CreateArticleInput): Promise<ArticleData> {
    const payload = sanitizeArticlePayload(data);
    const res = await apiRequest<{ success: boolean; data: ArticleData }>('/articles', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    return res.data;
  },

  // 5. Update Existing Article
  async updateArticle(id: string, data: CreateArticleInput): Promise<ArticleData> {
    const payload = sanitizeArticlePayload(data);
    const res = await apiRequest<{ success: boolean; data: ArticleData }>(`/articles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    return res.data;
  },

  // 6. Editorial Review Queue (Admin Only)
  async getReviewQueue(query: { page?: number; limit?: number; status?: string; sourceOrigin?: 'ALL' | 'AI' | 'REPORTER' } = {}): Promise<ReviewQueueResponse> {
    const params = new URLSearchParams();
    if (query.page) params.append('page', String(query.page));
    if (query.limit) params.append('limit', String(query.limit));
    if (query.status) params.append('status', query.status);
    if (query.sourceOrigin) params.append('sourceOrigin', query.sourceOrigin);

    const res = await apiRequest<{ success: boolean; data: ReviewQueueResponse }>(
      `/articles/review/queue?${params.toString()}`
    );
    return res.data;
  },

  // 7. Admin Review Action (Publish, Schedule, Request Revision, Reject, Unpublish)
  async reviewArticle(
    id: string,
    reviewData: {
      action: 'PUBLISH' | 'SCHEDULE' | 'APPROVE' | 'REQUEST_REVISION' | 'REJECT' | 'UNPUBLISH';
      feedback?: string;
      category?: string;
      isLeadStory?: boolean;
      isTrending?: boolean;
      scheduledPublishAt?: string;
    }
  ): Promise<ArticleData> {
    const res = await apiRequest<{ success: boolean; data: ArticleData }>(`/articles/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify(reviewData)
    });
    return res.data;
  },

  // 8. Soft Delete Article
  async deleteArticle(id: string): Promise<void> {
    await apiRequest(`/articles/${id}`, {
      method: 'DELETE'
    });
  },

  // 9. Upload Image File from computer (supports both admin and reporter tokens)
  async uploadImage(file: File): Promise<string> {
    const uploaded = await uploadArticleMedia('/articles/upload', 'image', file, 'Image upload failed');
    return uploaded.imageUrl;
  },

  // 9b. Upload Exclusive Short Video Clip from computer/phone (MP4, WebM, MOV)
  async uploadVideo(file: File): Promise<string> {
    const uploaded = await uploadArticleMedia('/articles/upload-video', 'video', file, 'Video upload failed');
    return uploaded.videoUrl;
  },

  // 10. Lightweight Fetch for Real-Time Likes Count (bypasses browser cache without altering viewsCount)
  async getLikes(idOrSlug: string): Promise<{ id: string; likesCount: number }> {
    const res = await apiRequest<{ success: boolean; data: { id: string; likesCount: number } }>(
      `/articles/${encodeURIComponent(idOrSlug)}/like`,
      { cache: 'no-store' }
    );
    return res.data;
  },

  // 11. Toggle Like Article (Atomic Increment/Decrement)
  async toggleLike(idOrSlug: string, action: 'like' | 'unlike' = 'like'): Promise<{ id: string; likesCount: number }> {
    const res = await apiRequest<{ success: boolean; data: { id: string; likesCount: number } }>(
      `/articles/${encodeURIComponent(idOrSlug)}/like`,
      {
        method: 'POST',
        body: JSON.stringify({ action })
      }
    );
    return res.data;
  }
};
