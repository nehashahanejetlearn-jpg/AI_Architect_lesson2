import { ExternalLink } from 'lucide-react';
import { NEWS_BOT_CONFIG } from '../services/newsService.ts';
import { validateHttpUrl } from '../utils/rssParser.ts';

export function LiveDataSourcesSection() {
  return (
    <section id="sources" aria-labelledby="sources-heading" className="mt-10 scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 id="sources-heading" className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Live Data Sources &amp; Reference Links
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Direct websites and live API/RSS endpoints supplying readings to VayuScope India
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {NEWS_BOT_CONFIG.liveDataSources.map((source) => {
          const safeWebsite = validateHttpUrl(source.websiteUrl)?.toString();
          const safeEndpoint = validateHttpUrl(source.endpointUrl)?.toString();

          return (
            <article
              key={source.id}
              className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 hover:border-sky-400/50 rounded-xl p-6 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{source.category}</div>
                <h3 className="mt-1 text-base font-bold text-sky-700 dark:text-sky-400">
                  {source.name}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {source.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700/60 space-y-1.5 text-xs">
                {safeWebsite && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Website</span>
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-sky-400 hover:underline underline-offset-2 truncate"
                    >
                      <span className="truncate">{safeWebsite}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                )}
                {safeEndpoint && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Live Feed</span>
                    <a
                      href={safeEndpoint}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-2 truncate"
                    >
                      <span className="truncate">{safeEndpoint}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
