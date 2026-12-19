import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, RotateCcw } from 'lucide-react';
import { fetchRssArticles, NEWS_BOT_CONFIG } from '../services/newsService.ts';
import type { NewsArticlesPayload, RssFetchLogEntry } from '../types/news.ts';
import { validateHttpUrl } from '../utils/rssParser.ts';

function formatShortDate(raw: string): string {
  if (!raw) return 'Date unavailable';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function formatBotTimestamp(raw: string): string {
  if (!raw) return 'Not yet fetched';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function makeLogEntry(level: RssFetchLogEntry['level'], message: string): RssFetchLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: new Date().toLocaleTimeString('en-IN', { hour12: false }),
    level,
    message,
  };
}

export function NewsBotSection() {
  const [enabled, setEnabled] = useState<boolean>(NEWS_BOT_CONFIG.newsBotEnabled);
  const [feedUrlInput, setFeedUrlInput] = useState<string>(NEWS_BOT_CONFIG.rssFeedUrl);
  const [activeFeedUrl, setActiveFeedUrl] = useState<string>(NEWS_BOT_CONFIG.rssFeedUrl);
  const [payload, setPayload] = useState<NewsArticlesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [logs, setLogs] = useState<RssFetchLogEntry[]>(() => [
    makeLogEntry(
      'info',
      `Configuration loaded from src/config/newsBotConfig.json (newsBotEnabled=${NEWS_BOT_CONFIG.newsBotEnabled}, maxArticles=${NEWS_BOT_CONFIG.maxArticles}).`
    ),
  ]);

  const appendLog = useCallback((level: RssFetchLogEntry['level'], message: string) => {
    setLogs((prev) => [makeLogEntry(level, message), ...prev].slice(0, 12));
  }, []);

  const runFetch = useCallback(
    async (targetEnabled: boolean, targetUrl: string, signal?: AbortSignal, refresh = false) => {
      setErrorMessage(null);

      if (!targetEnabled) {
        setPayload(null);
        appendLog('warning', 'News bot is disabled. Skipped RSS feed retrieval.');
        return;
      }

      setIsLoading(true);
      try {
        const result = await fetchRssArticles(
          { enabled: targetEnabled, rssFeedUrl: targetUrl, refresh },
          signal
        );
        if (signal?.aborted) return;

        setPayload(result.payload);
        setActiveFeedUrl(result.payload.feedUrl);

        if (result.disabled) {
          appendLog('warning', result.notice || 'News bot fetching is disabled.');
        } else {
          const sourceLabel = result.payload.sourceMode === 'live-rss' ? 'live RSS feed' : 'saved snapshot';
          appendLog(
            'success',
            `Retrieved ${result.payload.articleCount} article(s) from ${sourceLabel} (${result.payload.feedUrl}).`
          );
          if (result.notice) {
            appendLog('info', result.notice);
          }
        }
      } catch (err) {
        if (signal?.aborted) return;
        const msg = err instanceof Error ? err.message : 'Unable to fetch articles from RSS feed.';
        setErrorMessage(msg);
        appendLog('error', `Feed error for "${targetUrl}": ${msg}`);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [appendLog]
  );

  useEffect(() => {
    const controller = new AbortController();
    void runFetch(NEWS_BOT_CONFIG.newsBotEnabled, NEWS_BOT_CONFIG.rssFeedUrl, controller.signal, false);
    return () => controller.abort();
  }, [runFetch]);

  const handleToggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    if (!next) {
      setErrorMessage(null);
      setPayload(null);
      appendLog('warning', 'News bot disabled by user control. No RSS requests will be sent.');
    } else {
      appendLog('info', 'News bot enabled. Starting RSS retrieval.');
      void runFetch(true, feedUrlInput.trim() || NEWS_BOT_CONFIG.rssFeedUrl, undefined, false);
    }
  };

  const handleSubmitFetch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runFetch(enabled, feedUrlInput.trim(), undefined, true);
  };

  const handleResetDefault = () => {
    setFeedUrlInput(NEWS_BOT_CONFIG.rssFeedUrl);
    setActiveFeedUrl(NEWS_BOT_CONFIG.rssFeedUrl);
    appendLog('info', 'Reset RSS feed URL to default value in src/config/newsBotConfig.json.');
    if (enabled) {
      void runFetch(true, NEWS_BOT_CONFIG.rssFeedUrl, undefined, true);
    }
  };

  const safeWebsiteUrl = validateHttpUrl(payload?.feedWebsiteUrl || NEWS_BOT_CONFIG.feedWebsiteUrl)?.toString() ?? null;
  const safeFeedUrl = validateHttpUrl(activeFeedUrl)?.toString() ?? null;

  return (
    <section id="news" aria-labelledby="news-heading" className="scroll-mt-24">
      {/* Clean Header matching reference screenshot */}
      <div className="mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1
            id="news-heading"
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Air Quality News
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span>
              Updated by my news bot:{' '}
              <span className="font-mono text-xs sm:text-sm">
                {payload?.fetchedAtIso ? formatBotTimestamp(payload.fetchedAtIso) : isLoading ? 'Syncing…' : 'Paused'}
              </span>
            </span>
            {safeWebsiteUrl && (
              <>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                <a
                  href={safeWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline underline-offset-2"
                >
                  <span>Source website</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleEnabled}
          aria-pressed={enabled}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
            enabled
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-[#1E293B] dark:text-sky-400 dark:border-slate-700 hover:dark:border-sky-400/60'
              : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#1E293B] dark:text-slate-400 dark:border-slate-700'
          }`}
        >
          {enabled ? 'News Bot: Enabled' : 'News Bot: Disabled'}
        </button>
      </div>

      {/* Graceful Error State */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 p-4 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200"
        >
          <strong className="font-semibold">RSS Feed Error:</strong> {errorMessage}
        </div>
      )}

      {/* Disabled State */}
      {!enabled && !isLoading && (
        <div className="mb-6 p-8 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-[#1E293B] text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-white">News bot fetching is currently disabled.</p>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Enable the news bot above (or set <span className="font-mono">newsBotEnabled</span> to{' '}
            <span className="font-mono">true</span> in <span className="font-mono">src/config/newsBotConfig.json</span>) to retrieve live RSS articles.
          </p>
        </div>
      )}

      {/* Loading Skeleton (3-column grid) */}
      {enabled && isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading RSS articles">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/60 p-6 animate-pulse"
            >
              <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-2 h-4 w-2/3 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-4 h-3 w-20 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-4 h-3 w-full bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="mt-2 h-3 w-4/5 bg-slate-200 dark:bg-slate-700 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* 3-Column News Card Grid matching reference screenshot */}
      {enabled && !isLoading && payload && payload.articles.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {payload.articles.map((article, index) => {
            const safeArticleUrl = validateHttpUrl(article.link)?.toString();
            return (
              <article
                key={`${index}-${article.link}`}
                className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 hover:border-sky-400/60 dark:hover:border-sky-400/50 rounded-xl p-6 flex flex-col transition-colors duration-150 shadow-sm dark:shadow-lg dark:shadow-slate-950/25"
              >
                <h2 className="text-[17px] font-bold leading-snug text-sky-700 dark:text-sky-400">
                  {safeArticleUrl ? (
                    <a
                      href={safeArticleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-sky-600 dark:hover:text-sky-300 hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-sky-400 rounded"
                    >
                      {article.title}
                    </a>
                  ) : (
                    article.title
                  )}
                </h2>

                <time className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatShortDate(article.pubDate)}
                </time>

                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200/90 line-clamp-4">
                  {article.description}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {/* Compact RSS Controls & Retrieval Log below the clean card grid */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5">
          <form onSubmit={handleSubmitFetch} className="flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1 min-w-0">
              <label htmlFor="rss-feed-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                RSS Feed URL (<span className="font-mono">src/config/newsBotConfig.json</span>)
              </label>
              <input
                id="rss-feed-url"
                type="text"
                value={feedUrlInput}
                onChange={(e) => setFeedUrlInput(e.target.value)}
                placeholder="https://example.com/rss.xml"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={!enabled || isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                {isLoading ? 'Fetching' : 'Fetch RSS'}
              </button>
              <button
                type="button"
                onClick={handleResetDefault}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </form>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Up to {NEWS_BOT_CONFIG.maxArticles} articles · Repeated stories are expected (no deduplication)
            </span>
            {safeFeedUrl && (
              <a
                href={safeFeedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-600 dark:text-sky-400 hover:underline underline-offset-2 truncate max-w-full"
              >
                <span className="truncate max-w-[280px]">Open RSS XML</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Retrieval Logs
            </h3>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {payload ? `${payload.articleCount} articles` : '0 articles'}
            </span>
          </div>

          <ul className="space-y-1.5 font-mono text-[11px] max-h-24 overflow-y-auto" aria-live="polite">
            {logs.map((entry) => {
              const toneClass =
                entry.level === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : entry.level === 'error'
                    ? 'text-rose-700 dark:text-rose-400'
                    : entry.level === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-400';

              return (
                <li key={entry.id} className="flex items-baseline gap-2">
                  <span className="text-slate-400 dark:text-slate-500 shrink-0">{entry.timestampIso}</span>
                  <span className={`font-semibold uppercase shrink-0 ${toneClass}`}>{entry.level}</span>
                  <span className="text-slate-700 dark:text-slate-300 break-all">{entry.message}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
