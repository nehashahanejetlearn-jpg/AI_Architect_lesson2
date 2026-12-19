import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'src', 'config', 'newsBotConfig.json');

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

function validateHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    const lower = entity.toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower) ? NAMED_ENTITIES[lower] : full;
  });
}

function stripCdata(value) {
  return value.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1');
}

function cleanXmlText(raw) {
  const unwrapped = stripCdata(String(raw || '').trim());
  const firstDecode = decodeHtmlEntities(unwrapped);
  const withoutScripts = firstDecode
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, ' ');
  const finalDecode = decodeHtmlEntities(withoutTags);
  return finalDecode.replace(/\s+/g, ' ').trim();
}

function extractTagContent(block, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(block);
  return match ? match[1] : '';
}

function extractAtomLink(block) {
  const hrefRegex = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i;
  const match = hrefRegex.exec(block);
  if (match && match[1]) return match[1].trim();
  return extractTagContent(block, 'link');
}

function parseRssFeed(xml, feedUrl, maxArticles = 10) {
  const cappedMax = Math.min(Math.max(1, Math.floor(maxArticles)), 10);
  const trimmed = String(xml || '').trim();
  if (!trimmed || (!/<rss[\s>]/i.test(trimmed) && !/<feed[\s>]/i.test(trimmed) && !/<channel[\s>]/i.test(trimmed))) {
    throw new Error('Response is not a valid RSS or Atom XML feed.');
  }

  const parsedFeedUrl = validateHttpUrl(feedUrl);
  const fallbackWebsite = parsedFeedUrl ? `${parsedFeedUrl.protocol}//${parsedFeedUrl.host}/` : '';

  const channelMatch = /<channel[\s>]([\s\S]*?)<\/channel>/i.exec(trimmed);
  const headerSource = channelMatch ? channelMatch[1].split(/<item[\s>]/i)[0] : trimmed.split(/<entry[\s>]/i)[0];
  const feedTitle = cleanXmlText(extractTagContent(headerSource, 'title')) || 'RSS News Feed';
  const rawFeedLink = cleanXmlText(stripCdata(extractAtomLink(headerSource)));
  const feedWebsiteUrl = validateHttpUrl(rawFeedLink)?.toString() || fallbackWebsite;

  // No duplicate detection or article memory (repeated stories are expected)
  const articles = [];
  const itemRegex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let itemMatch;
  while ((itemMatch = itemRegex.exec(trimmed)) !== null && articles.length < cappedMax) {
    const block = itemMatch[1];
    const title = cleanXmlText(extractTagContent(block, 'title'));
    const rawLink = decodeHtmlEntities(stripCdata(extractTagContent(block, 'link')).trim());
    const validLink = validateHttpUrl(rawLink);
    const pubDate = cleanXmlText(extractTagContent(block, 'pubDate') || extractTagContent(block, 'dc:date'));
    const description = cleanXmlText(
      extractTagContent(block, 'description') || extractTagContent(block, 'content:encoded')
    );

    if (title && validLink) {
      articles.push({
        title,
        link: validLink.toString(),
        pubDate: pubDate || new Date().toUTCString(),
        description: description || 'No description provided by the RSS feed.',
      });
    }
  }

  if (articles.length === 0) {
    const entryRegex = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi;
    let entryMatch;
    while ((entryMatch = entryRegex.exec(trimmed)) !== null && articles.length < cappedMax) {
      const block = entryMatch[1];
      const title = cleanXmlText(extractTagContent(block, 'title'));
      const rawLink = decodeHtmlEntities(stripCdata(extractAtomLink(block)).trim());
      const validLink = validateHttpUrl(rawLink);
      const pubDate = cleanXmlText(extractTagContent(block, 'published') || extractTagContent(block, 'updated'));
      const description = cleanXmlText(extractTagContent(block, 'summary') || extractTagContent(block, 'content'));

      if (title && validLink) {
        articles.push({
          title,
          link: validLink.toString(),
          pubDate: pubDate || new Date().toUTCString(),
          description: description || 'No description provided by the feed.',
        });
      }
    }
  }

  return { feedTitle, feedWebsiteUrl, articles };
}

async function main() {
  console.log('[NewsBot] Reading configuration from src/config/newsBotConfig.json...');
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));

  if (!config.newsBotEnabled) {
    console.log('[NewsBot] News bot is disabled in configuration. Skipping RSS retrieval.');
    return;
  }

  const parsedUrl = validateHttpUrl(config.rssFeedUrl);
  if (!parsedUrl) {
    console.error(`[NewsBot] Invalid RSS feed URL configured: "${config.rssFeedUrl}"`);
    process.exitCode = 1;
    return;
  }

  const maxArticles = Math.min(Math.max(1, Number(config.maxArticles) || 10), 10);
  const outputRelPath = typeof config.dataFilePath === 'string' ? config.dataFilePath : 'public/data/news-articles.json';
  const outputPath = path.resolve(ROOT_DIR, outputRelPath);
  if (!outputPath.startsWith(ROOT_DIR + path.sep)) {
    console.error('[NewsBot] Invalid dataFilePath outside repository root.');
    process.exitCode = 1;
    return;
  }

  console.log(`[NewsBot] Fetching up to ${maxArticles} articles from ${parsedUrl.toString()}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
        'User-Agent': 'VayuScopeIndia-NewsBot/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} (${response.statusText})`);
    }

    const xml = await response.text();
    const parsed = parseRssFeed(xml, parsedUrl.toString(), maxArticles);

    const payload = {
      feedUrl: parsedUrl.toString(),
      feedName: parsed.feedTitle || config.feedName,
      feedWebsiteUrl: parsed.feedWebsiteUrl || config.feedWebsiteUrl,
      fetchedAtIso: new Date().toISOString(),
      articleCount: parsed.articles.length,
      sourceMode: 'static-json',
      articles: parsed.articles,
    };

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2) + '\n', 'utf-8');

    console.log(`[NewsBot] Success: Retrieved and saved ${payload.articleCount} article(s) to ${outputRelPath}.`);
  } catch (err) {
    const msg = err instanceof Error ? (err.name === 'AbortError' ? 'Request timed out.' : err.message) : String(err);
    console.error(`[NewsBot] Feed error: ${msg}`);
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
}

main();
