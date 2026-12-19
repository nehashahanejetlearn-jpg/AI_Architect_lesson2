export interface LiveDataSource {
  id: string;
  name: string;
  category: string;
  websiteUrl: string;
  endpointUrl: string;
  description: string;
}

export interface NewsBotConfig {
  newsBotEnabled: boolean;
  rssFeedUrl: string;
  feedName: string;
  feedWebsiteUrl: string;
  maxArticles: number;
  dataFilePath: string;
  liveDataSources: LiveDataSource[];
}

export interface NewsArticle {
  title: string;
  link: string;
  pubDate: string;
  description: string;
}

export interface NewsArticlesPayload {
  feedUrl: string;
  feedName: string;
  feedWebsiteUrl: string;
  fetchedAtIso: string;
  articleCount: number;
  sourceMode: 'live-rss' | 'static-json';
  articles: NewsArticle[];
}

export interface RssFetchLogEntry {
  id: string;
  timestampIso: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}
