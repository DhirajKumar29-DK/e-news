/**
 * Utility functions for stripping HTML tags and cleaning text/content
 */

/**
 * Strips all HTML tags and decodes common HTML entities for plain text display.
 * Perfect for summaries, highlights, titles, and SEO meta tags.
 */
export function stripHtml(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks whether a given string contains HTML tags.
 */
export function hasHtmlTags(input: string | null | undefined): boolean {
  if (!input) return false;
  return /<[a-z][\s\S]*>/i.test(input);
}

/**
 * Cleans and safely formats article HTML for rendering with dangerouslySetInnerHTML.
 * Ensures malformed wrapper tags are normalized.
 */
export function formatArticleHtml(input: string | null | undefined): string {
  if (!input) return '';
  let html = input.trim();
  
  // If no html tags found, wrap paragraphs by newline
  if (!hasHtmlTags(html)) {
    const paragraphs = html.split(/\n\s*\n|\n/).map(p => p.trim()).filter(Boolean);
    return paragraphs.map(p => `<p>${p}</p>`).join('');
  }

  // Remove potential dangerous script/style tags
  html = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

  // Safely neutralize dangerous script execution schemes in hrefs without altering normal links or tags
  html = html.replace(/href\s*=\s*["']\s*(?:javascript|vbscript|data):[^"']*["']/gi, 'href="#"');

  // Normalize x.com URLs inside twitter blockquotes to twitter.com for widget rendering
  html = html.replace(/href=["']https?:\/\/x\.com\/([^"']+)["']/gi, 'href="https://twitter.com/$1"');

  // Unwrap obsolete/translate <font> tags while preserving inner text
  while (/<font\b[^>]*>/i.test(html)) {
    html = html.replace(/<font\b[^>]*>([\s\S]*?)<\/font>/gi, '$1');
  }

  // Strip rogue font-family, font-size, line-height, and white/initial backgrounds from inline styles
  html = html.replace(/style\s*=\s*(["'])([\s\S]*?)\1/gi, (match, quote, styleStr) => {
    const cleaned = styleStr
      .replace(/(?:font-family|font-size|line-height)\s*:[^;]+;?/gi, '')
      .replace(/background(?:-color)?\s*:\s*(?:transparent|initial|rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)|rgba?\(\s*255\s*,\s*255\s*,\s*255[^)]*\)|#fff(?:fff)?);?/gi, '')
      .trim();
    return cleaned ? `style=${quote}${cleaned}${quote}` : '';
  });

  // Strip empty spans created after removing style attributes
  html = html.replace(/<span\s*>([\s\S]*?)<\/span>/gi, '$1');

  return html;
}

/**
 * Converts rich HTML content into clean plain text paragraphs with standard line breaks.
 * Strips <p>, <h>, <div>, <span>, etc., while preserving natural paragraph separations.
 */
export function cleanHtmlToPlainText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(h[1-6]|div|blockquote)[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Returns a clean card summary preferring subHeadline/summary and safely falling back to content.
 */
export function getArticleSummary(
  article: { subHeadline?: string | null; summary?: string | null; content?: string | null } | null | undefined,
  maxLength = 160
): string {
  if (!article) return '';
  const direct = stripHtml(article.subHeadline) || stripHtml(article.summary);
  if (direct) return direct;
  const excerpt = stripHtml(article.content);
  if (!excerpt) return '';
  return excerpt.length > maxLength ? `${excerpt.slice(0, maxLength)}...` : excerpt;
}

