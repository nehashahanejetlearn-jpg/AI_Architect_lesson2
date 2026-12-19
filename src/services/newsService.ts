import rawConfig from '../config/newsBotConfig.json';
import type { NewsArticlesPayload, NewsBotConfig } from '../types/news.ts';
import { validateHttpUrl } from '../utils/rssParser.ts';

export const NEWS_BOT_CONFIG: NewsBotConfig = rawConfig as NewsBotConfig;

export interface FetchRssResult {
  payload: NewsArticlesPayload;
  disabled?: boolean;
  notice?: string;
}

export async function fetchRssArticles(
  options: { enabled: boolean; rssFeedUrl: string; refresh?: boolean },
  signal?: AbortSignal
): Promise<FetchRssResult> {
  if (!options.enabled) {
    return {
      disabled: true,
      notice: 'News bot fetching is disabled. Enable it to retrieve live RSS articles.',
      payload: {
        feedUrl: options.rssFeedUrl,
        feedName: NEWS_BOT_CONFIG.feedName,
        feedWebsiteUrl: NEWS_BOT_CONFIG.feedWebsiteUrl,
        fetchedAtIso: new Date().toISOString(),
        articleCount: 0,
        sourceMode: 'live-rss',
        articles: [],
      },
    };
  }

  const validUrl = validateHttpUrl(options.rssFeedUrl);
  if (!validUrl) {
    throw new Error('Invalid RSS feed URL. Please enter a valid http:// or https:// address.');
  }

  const params = new URLSearchParams({
    enabled: 'true',
    url: validUrl.toString(),
  });
  if (options.refresh) {
    params.set('refresh', 'true');
  }

  let response: Response;
  try {
    response = await fetch(`/api/rss?${params.toString()}`, { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    // Static host fallback (e.g., GitHub Pages where /api/rss backend is absent)
    return await fetchStaticFallbackJson(validUrl.toString(), signal);
  }

  // Handle GitHub Pages / static server returning 404 or non-JSON HTML for /api/rss
  const contentType = response.headers.get('content-type') || '';
  if (response.status === 404 || (response.ok && !contentType.includes('application/json'))) {
    return await fetchStaticFallbackJson(validUrl.toString(), signal);
  }

  const body = (await response.json()) as Partial<NewsArticlesPayload> & {
    error?: string;
    disabled?: boolean;
    message?: string;
    notice?: string;
  };

  if (!response.ok) {
    throw new Error(body.error || `RSS fetch failed with HTTP ${response.status}.`);
  }

  return {
    disabled: body.disabled,
    notice: body.notice || body.message,
    payload: {
      feedUrl: body.feedUrl || validUrl.toString(),
      feedName: body.feedName || NEWS_BOT_CONFIG.feedName,
      feedWebsiteUrl: validateHttpUrl(body.feedWebsiteUrl || '')?.toString() || NEWS_BOT_CONFIG.feedWebsiteUrl,
      fetchedAtIso: body.fetchedAtIso || new Date().toISOString(),
      articleCount: Array.isArray(body.articles) ? body.articles.length : 0,
      sourceMode: body.sourceMode === 'static-json' ? 'static-json' : 'live-rss',
      articles: Array.isArray(body.articles) ? body.articles.slice(0, NEWS_BOT_CONFIG.maxArticles || 10) : [],
    },
  };
}

async function fetchStaticFallbackJson(requestedUrl: string, signal?: AbortSignal): Promise<FetchRssResult> {
  const staticRes = await fetch('./data/news-articles.json', { signal });
  if (!staticRes.ok) {
    throw new Error('Live RSS proxy is unavailable and static news-articles.json could not be loaded.');
  }
  const data = (await staticRes.json()) as NewsArticlesPayload;
  const articles = Array.isArray(data.articles) ? data.articles.slice(0, NEWS_BOT_CONFIG.maxArticles || 10) : [];
  return {
    notice: 'Loaded static GitHub Pages snapshot (./data/news-articles.json).',
    payload: {
      feedUrl: data.feedUrl || requestedUrl,
      feedName: data.feedName || NEWS_BOT_CONFIG.feedName,
      feedWebsiteUrl: validateHttpUrl(data.feedWebsiteUrl || '')?.toString() || NEWS_BOT_CONFIG.feedWebsiteUrl,
      fetchedAtIso: data.fetchedAtIso || '',
      articleCount: articles.length,
      sourceMode: 'static-json',
      articles,
    },
  };
}
