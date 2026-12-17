import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import Parser from 'rss-parser';

import {
  MAX_ARTICLE_AGE_HOURS,
  SourceConfigSchema,
} from './schema.ts';
import type { FailedFeed, RawArticle, SourceConfig } from './schema.ts';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_ARTICLES = 200;
const MAX_GEMINI_ARTICLES = 100;
const MAX_SUMMARY_LENGTH = 800;

interface RssItem {
  title?: string;
  link?: string;
  guid?: string;
  isoDate?: string;
  pubDate?: string;
  contentSnippet?: string;
  content?: string;
  summary?: string;
  description?: string;
}

export interface FetchResult {
  articles: RawArticle[];
  failedFeeds: FailedFeed[];
  warnings: string[];
}

const parser = new Parser<Record<string, unknown>, RssItem>();

export async function loadSources(rootDir: string): Promise<SourceConfig[]> {
  const filePath = path.join(rootDir, 'config', 'sources.json');
  const raw = await readFile(filePath, 'utf8');
  const json: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''));
  return SourceConfigSchema.array().parse(json);
}

export function stripHtml(input: string): string {
  if (!input) {
    return '';
  }
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanUrl(input: string): string {
  try {
    const url = new URL(input);
    for (const key of [...url.searchParams.keys()]) {
      const normalized = key.toLowerCase();
      if (
        normalized.startsWith('utm_') ||
        normalized === 'wt_mc' ||
        normalized === 'ref'
      ) {
        url.searchParams.delete(key);
      }
    }
    url.hash = '';
    return url.toString();
  } catch {
    return input.trim();
  }
}

function hashUrl(url: string): string {
  let normalized = url;
  try {
    const parsed = new URL(url);
    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.protocol = parsed.protocol.toLowerCase();
    normalized = parsed.toString();
  } catch {
    normalized = url.toLowerCase();
  }
  if (normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

function parseDate(value: string | undefined): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function buildSummary(item: RssItem): string {
  const plain = item.contentSnippet?.trim();
  const source =
    plain && plain.length > 0
      ? plain
      : stripHtml(item.content ?? item.summary ?? item.description ?? '');
  return stripHtml(source).slice(0, MAX_SUMMARY_LENGTH).trim();
}

async function fetchFeed(
  source: SourceConfig,
  cutoff: number,
  now: number,
  fetchedAt: string,
): Promise<RawArticle[]> {
  const response = await fetch(source.rssUrl, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      accept: 'application/rss+xml, application/xml, text/xml, */*',
      'user-agent': 'PerspektivRadar/1.0 (+https://github.com/perspektivradar)',
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  }

  const xml = await response.text();
  const feed = await parser.parseString(xml);
  const items = feed.items ?? [];
  const articles: RawArticle[] = [];

  for (const item of items) {
    const rawLink = item.link?.trim();
    if (!rawLink) {
      continue;
    }

    let link: string;
    try {
      link = cleanUrl(new URL(rawLink, source.rssUrl).toString());
    } catch {
      continue;
    }

    const title = stripHtml(item.title ?? '');
    if (!title) {
      continue;
    }

    const parsedDate = parseDate(item.isoDate ?? item.pubDate);
    const publishedAt = parsedDate
      ? Math.min(parsedDate.getTime(), now)
      : now;

    if (publishedAt < cutoff) {
      continue;
    }

    articles.push({
      id: hashUrl(link),
      title,
      url: link,
      sourceId: source.id,
      sourceName: source.name,
      publishedAt: new Date(publishedAt).toISOString(),
      summary: buildSummary(item),
      fetchedAt,
    });
  }

  return articles;
}

export async function fetchAllFeeds(
  sources: SourceConfig[],
): Promise<FetchResult> {
  const fetchedAt = new Date().toISOString();
  const now = Date.now();
  const cutoff = now - MAX_ARTICLE_AGE_HOURS * 60 * 60 * 1000;

  const results = await Promise.allSettled(
    sources.map((source) => fetchFeed(source, cutoff, now, fetchedAt)),
  );

  const failedFeeds: FailedFeed[] = [];
  const collected: RawArticle[] = [];

  results.forEach((result, index) => {
    const source = sources[index];
    if (!source) {
      return;
    }
    if (result.status === 'fulfilled') {
      collected.push(...result.value);
      console.log(
        `[fetch] ${source.name}: ${result.value.length} aktuelle Artikel`,
      );
      return;
    }
    const message =
      result.reason instanceof Error
        ? result.reason.message
        : String(result.reason);
    failedFeeds.push({
      sourceId: source.id,
      sourceName: source.name,
      url: source.rssUrl,
      error: message,
    });
    console.warn(
      `[fetch] ${source.name} (${source.rssUrl}) fehlgeschlagen: ${message}`,
    );
  });

  const warnings: string[] = [];
  const seen = new Set<string>();
  const deduplicated: RawArticle[] = [];

  collected.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  for (const article of collected) {
    if (seen.has(article.id)) {
      continue;
    }
    seen.add(article.id);
    deduplicated.push(article);
  }

  if (deduplicated.length > MAX_ARTICLES) {
    warnings.push(
      `${deduplicated.length - MAX_ARTICLES} Artikel wurden wegen des Limits von ${MAX_ARTICLES} verworfen.`,
    );
  }

  return {
    articles: deduplicated.slice(0, MAX_ARTICLES),
    failedFeeds,
    warnings,
  };
}
