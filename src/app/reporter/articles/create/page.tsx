'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText, Send, Save, ArrowLeft, UploadCloud, X,
  AlertCircle, CheckCircle2, Image as ImageIcon, Plus, Trash2
} from 'lucide-react';
import { ReporterLayout } from '@/components/reporter/ReporterLayout';
import { useReporterAuth } from '@/context/ReporterAuthContext';
import { articleService } from '@/services/articleService';
import { categoryService, CategoryData } from '@/services/categoryService';
import RichTextEditor from '@/components/admin/RichTextEditor';
import { ArticleCoverVideoField } from '@/components/admin/ArticleCoverVideoField';
import { StateOptionGroups } from '@/components/common/StateOptionGroups';
import { TypingLanguage } from '@/utils/hindiTransliterate';
import { TypingLanguageToggle, readStoredTypingLanguage } from '@/components/common/TypingLanguageToggle';
import { TranslatableInput } from '@/components/common/TranslatableField';

const FALLBACK_CATEGORIES: { id: string; slug: string; name: string }[] = [
  { id: '1', slug: 'india', name: 'India / National' },
  { id: '2', slug: 'crime', name: 'Crime & Security' },
  { id: '3', slug: 'global', name: 'Global & International' },
  { id: '4', slug: 'entertainment', name: 'Entertainment' },
  { id: '5', slug: 'sports', name: 'Cricket & Sports' },
  { id: '6', slug: 'business', name: 'Business & Markets' },
  { id: '7', slug: 'tech', name: 'Technology & AI' },
  { id: '8', slug: 'education', name: 'Education & Jobs' },
  { id: '9', slug: 'lifestyle', name: 'Lifestyle & Health' },
  { id: '10', slug: 'spiritual', name: 'Dharm & Spiritual' }
];

function CreateArticleContent() {
  const router = useRouter();
  const { reporter } = useReporterAuth();

  const [categories, setCategories] = useState<CategoryData[]>(() => {
    const cached = categoryService.getCachedCategories();
    return cached.length > 0 ? cached : (FALLBACK_CATEGORIES as any);
  });

  const [title, setTitle] = useState('');
  const [subHeadline, setSubHeadline] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('india');
  const [subCategory, setSubCategory] = useState('');
  const [articleState, setArticleState] = useState('');
  const [featuredImage, setFeaturedImage] = useState('');
  const [featuredVideo, setFeaturedVideo] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [bulletPoints, setBulletPoints] = useState<string[]>(['', '', '']);
  const [tags, setTags] = useState('');

  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [typingLang, setTypingLang] = useState<TypingLanguage>('en');

  React.useEffect(() => {
    setTypingLang(readStoredTypingLanguage());
  }, []);

  const handleAddBullet = () => {
    setBulletPoints(prev => [...prev, '']);
  };

  const handleRemoveBullet = (index: number) => {
    setBulletPoints(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleBulletChange = (index: number, val: string) => {
    setBulletPoints(prev => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  React.useEffect(() => {
    categoryService.getCategories().then((cats) => {
      if (cats && cats.length > 0) {
        setCategories(cats);
        if (!category && cats[0]) {
          setCategory(cats[0].slug);
        }
      }
    }).catch(console.warn);
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];

    try {
      setIsUploadingImg(true);
      setErrorMsg(null);
      const url = await articleService.uploadImage(file);
      setFeaturedImage(url);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to upload photo.');
    } finally {
      setIsUploadingImg(false);
    }
  };

  const handleSave = async (submitForReview: boolean) => {
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Please enter a headline for the news story.');
      return;
    }

    if (!content.trim() || content === '<p></p>') {
      setErrorMsg('Please write the article story content.');
      return;
    }

    try {
      setIsSubmitting(true);
      const activeBullets = bulletPoints
        .map(b => b.trim())
        .filter(Boolean);

      await articleService.createArticle({
        title: title.trim(),
        subHeadline: subHeadline.trim() || null,
        content: content.trim(),
        category,
        subCategory: subCategory.trim() || null,
        state: articleState || null,
        featuredImage: featuredImage || null,
        featuredVideo: featuredVideo.trim() || null,
        imageCaption: imageCaption.trim() || null,
        bulletPoints: activeBullets.length > 0 ? activeBullets : null,
        tags: tags.trim() || null,
        status: submitForReview ? 'PENDING_REVIEW' : 'DRAFT'
      });

      router.push('/reporter/articles');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save article.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Top Back Navigation (Desktop only) */}
      <div className="hidden sm:block">
        <Link
          href="/reporter/dashboard"
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-500 hover:text-red-600 transition-colors py-1 px-1 group"
        >
          <div className="w-7 h-7 rounded-xl bg-white border border-slate-200 flex items-center justify-center group-hover:border-red-300 group-hover:bg-red-50 transition-colors shadow-2xs">
            <ArrowLeft className="w-4 h-4 text-slate-600 group-hover:text-red-600 transition-colors" />
          </div>
          <span>Back to Dashboard</span>
        </Link>
      </div>

      {/* Top Header Card */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-black font-serif text-slate-900">
            Draft Field News Story
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Submitted stories are reviewed by the Vartiq editorial desk before live publication.
          </p>
        </div>
        <TypingLanguageToggle value={typingLang} onChange={setTypingLang} />
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start space-x-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      {/* Main Form Body */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
        {/* Headline */}
        <div className="space-y-1.5">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
            Story Headline / Title *
          </label>
          <TranslatableInput
            type="text"
            required
            typingLang={typingLang}
            placeholder="e.g. Flood Alert in North Bihar: Ganga Water Crosses Danger Mark in 4 Districts"
            value={title}
            onValueChange={setTitle}
            style={{ fontFamily: "'Merriweather', Georgia, 'Noto Sans Devanagari', serif" }}
            className="w-full px-4 py-3 bg-slate-50 focus:bg-white border border-slate-200 rounded-2xl text-sm font-bold leading-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all font-serif"
          />
        </div>

        {/* Subheading / Summary */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
            Sub-Headline / 1-Line Summary
          </label>
          <TranslatableInput
            type="text"
            typingLang={typingLang}
            placeholder="Brief 1-line key takeaway for readers..."
            value={subHeadline}
            onValueChange={setSubHeadline}
            className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
          />
        </div>

        {/* Category & Sub-Topic Row (Exact Matching Admin CMS) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
              Proposed Category *
            </label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all cursor-pointer"
            >
              {categories.map(cat => (
                <option key={cat.id || cat.slug} value={cat.slug}>{cat.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
              Sub-Topic / Tag
            </label>
            <input
              type="text"
              placeholder="e.g. Weather / Monsoon"
              value={subCategory}
              onChange={e => setSubCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 col-span-full">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
              State / Region <span className="text-slate-400 font-semibold normal-case">(Optional)</span>
            </label>
            <select
              value={articleState}
              onChange={e => setArticleState(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
            >
              <StateOptionGroups />
            </select>
          </div>
        </div>

        {/* Featured Image Box */}
        <div className="space-y-2">
          <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
            Featured News Photo
          </label>

          {featuredImage ? (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 max-h-72">
              <img
                src={featuredImage}
                alt="Featured Preview"
                className="w-full h-64 object-cover"
              />
              <button
                type="button"
                onClick={() => setFeaturedImage('')}
                className="absolute top-3 right-3 p-1.5 bg-black/60 text-white rounded-full hover:bg-black transition-colors"
                title="Remove Photo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="border-2 border-dashed border-slate-200 hover:border-slate-300 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer bg-slate-50 hover:bg-slate-100/60 transition-colors">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              {isUploadingImg ? (
                <div className="space-y-1">
                  <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <span className="text-xs font-bold text-slate-600 block">Uploading Photo...</span>
                </div>
              ) : (
                <>
                  <UploadCloud className="w-7 h-7 text-slate-400 mb-1.5" />
                  <span className="text-xs font-bold text-slate-700 block">Upload Story Photo</span>
                  <span className="text-[10px] text-slate-400 block">JPG, PNG, WebP (Max 15MB)</span>
                </>
              )}
            </label>
          )}

          {featuredImage && (
            <TranslatableInput
              type="text"
              typingLang={typingLang}
              placeholder="Photo caption or image source attribution..."
              value={imageCaption}
              onValueChange={setImageCaption}
              className="w-full px-3.5 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all mt-2"
            />
          )}

          <ArticleCoverVideoField
            videoUrl={featuredVideo}
            onVideoUrlChange={setFeaturedVideo}
            featuredImage={featuredImage}
            onFeaturedImageChange={setFeaturedImage}
            onError={msg => setErrorMsg(msg || null)}
          />
        </div>

        {/* Key Story Highlights (Bullet Points) - Above Rich Text Editor */}
        <div className="p-5 sm:p-6 rounded-2xl border border-amber-200/80 bg-amber-50/30 space-y-3">
          <div className="flex items-center justify-between border-b border-amber-200/60 pb-2.5">
            <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-amber-900">
              <FileText className="w-4 h-4 text-amber-700" />
              <span>Key Story Highlights (Bullet Points)</span>
            </div>
            <button
              type="button"
              onClick={handleAddBullet}
              className="inline-flex items-center space-x-1 text-xs font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg border border-amber-300 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Highlight</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-600 font-medium">
            Key takeaway points displayed in a prominent highlighted box at the top of the published article for quick reader skimming.
          </p>

          <div className="space-y-2.5">
            {bulletPoints.map((bullet, idx) => (
              <div key={idx} className="flex items-center space-x-2 group">
                <span className="w-6 h-6 rounded-lg bg-white text-amber-800 text-xs font-bold flex items-center justify-center shrink-0 border border-amber-300 shadow-xs">
                  {idx + 1}
                </span>
                <TranslatableInput
                  type="text"
                  typingLang={typingLang}
                  wrapperClassName="flex-1 min-w-0"
                  placeholder={`Key highlight point #${idx + 1}...`}
                  value={bullet}
                  onValueChange={(val) => handleBulletChange(idx, val)}
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
                />
                {bulletPoints.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBullet(idx)}
                    className="p-2 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                    title="Remove point"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddBullet}
            className="w-full py-2.5 mt-2 border-2 border-dashed border-amber-300/80 hover:border-amber-400 rounded-xl text-xs font-bold text-amber-800 hover:text-amber-950 bg-white/70 hover:bg-amber-100/50 transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Another Highlight Point</span>
          </button>
        </div>

        {/* Story Body Editor */}
        <div className="space-y-1.5">
          <RichTextEditor
            value={content}
            onChange={setContent}
            typingLang={typingLang}
            onTypingLangChange={setTypingLang}
            label="Story Content &amp; Full Report *"
            placeholder="Write the full report here... Include eyewitness quotes, official figures, and ground details."
          />
        </div>

        {/* Keywords / Tags */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
            Keywords / Search Tags (Comma-separated)
          </label>
          <input
            type="text"
            placeholder="e.g. Bihar Flood, Ganga River, Disaster Management, Breaking News"
            value={tags}
            onChange={e => setTags(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
          />
        </div>

        {/* Action Buttons at bottom */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-[11px] text-slate-400">
            Upon submission, our editorial desk will review the headline, facts, and category placement.
          </p>
          <div className="flex items-center space-x-2.5 w-full sm:w-auto">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(false)}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(true)}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white text-xs font-bold shadow-md shadow-red-600/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Submitting...' : 'Submit for Review'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CreateReporterArticlePage() {
  return (
    <ReporterLayout>
      <CreateArticleContent />
    </ReporterLayout>
  );
}

