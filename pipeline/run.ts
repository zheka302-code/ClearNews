import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AuditLogSchema,
  FeedOutputSchema,
} from './schema.ts';
import type {
  AuditLog,
  AuditStatus,
  FailedFeed,
  FeedOutput,
} from './schema.ts';
import { fetchAllFeeds, loadSources } from './fetch-rss.ts';
import { analyzeArticles } from './analyze.ts';

const MODEL = 'gemini-3.5-flash-lite';
const MAX_GEMINI_ARTICLES = 100;
const MAX_GEMINI_RETRIES = 3;
const GEMINI_RETRY_BASE_MS = 1000;

async function withRetryGemini<T>(promise: Promise<T>, operation: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_GEMINI_RETRIES; attempt += 1) {
    try {
      return await promise;
    } catch (error) {
      lastError = error;
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const isOverload =
        errorMessage.includes('503') ||
        errorMessage.includes('UNAVAILABLE') ||
        errorMessage.includes('overload');

      if (attempt < MAX_GEMINI_RETRIES && isOverload) {
        const backoffMs = GEMINI_RETRY_BASE_MS * 2 ** (attempt - 1);
        console.warn(
          `[run] Versuch ${attempt}/${MAX_GEMINI_RETRIES} fehlgeschlagen für ${operation}.`,
        );
        console.warn(
          `[run] Überlastung erkannt, warte ${backoffMs}ms vor erneutem Versuch...`,
        );
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }
      break;
    }
  }
  throw lastError;
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const FEED_PATH = path.join(DATA_DIR, 'feed.json');
const AUDIT_PATH = path.join(DATA_DIR, 'audit.json');

async function writeJson(filePath: string, value: unknown): Promise<void> {
  const content = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(filePath, content, { encoding: 'utf8' });
}

async function main(): Promise<void> {
  const startedAt = new Date();
  const runId = randomUUID();
  const warnings: string[] = [];
  let failedFeeds: FailedFeed[] = [];
  let articleCount = 0;
  let storyCount = 0;
  let feedWritten = false;
  let status: AuditStatus = 'success';
  let error: string | null = null;

  const finish = async (): Promise<void> => {
    const finishedAt = new Date();
    const audit: AuditLog = AuditLogSchema.parse({
      version: 1,
      runId,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
      status,
      model: MODEL,
      feedWritten,
      articleCount,
      storyCount,
      failedFeeds,
      warnings,
      error,
    });
    await mkdir(DATA_DIR, { recursive: true });
    await writeJson(AUDIT_PATH, audit);
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    status = 'skipped';
    error = 'GEMINI_API_KEY ist nicht gesetzt. Feed wurde nicht verändert.';
    warnings.push('Ohne GEMINI_API_KEY ist kein Clustering möglich.');
    console.warn(`[run] ${error}`);
    await finish();
    return;
  }

  try {
    const sources = await loadSources(ROOT);
    console.log(`[run] ${sources.length} Quellen aus config/sources.json geladen.`);

    const fetchResult = await fetchAllFeeds(sources);
    failedFeeds = fetchResult.failedFeeds;
    warnings.push(...fetchResult.warnings);
    articleCount = fetchResult.articles.length;

    // Limit articles for Gemini analysis
    const limitedArticles = fetchResult.articles.slice(0, MAX_GEMINI_ARTICLES);

    console.log(
      `[run] ${articleCount} eindeutige Artikel, ${failedFeeds.length} ausgefallene Feeds.`,
    );

    if (articleCount === 0) {
      throw new Error('Keine aktuellen Artikel innerhalb der letzten 36 Stunden gefunden.');
    }

    if (failedFeeds.length > 0) {
      status = 'partial';
      warnings.push(
        `${failedFeeds.length} von ${sources.length} Feeds konnten nicht geladen werden.`,
      );
    }

    const analyzeResult = await withRetryGemini(
      analyzeArticles({
        articles: limitedArticles,
        sources,
        apiKey,
        model: MODEL,
      }),
      'Gemini API Analyse',
    );

    if (analyzeResult.stories.length === 0) {
      throw new Error(
        'Gemini lieferte keine gültigen Cluster mit mindestens zwei Quellen.',
      );
    }

    const feed: FeedOutput = FeedOutputSchema.parse({
      version: 1,
      generatedAt: new Date().toISOString(),
      storyCount: analyzeResult.stories.length,
      stories: analyzeResult.stories,
    });

    await mkdir(DATA_DIR, { recursive: true });
    await writeJson(FEED_PATH, feed);
    feedWritten = true;
    storyCount = feed.storyCount;
    status = failedFeeds.length > 0 ? 'partial' : 'success';

    console.log(
      `[run] data/feed.json geschrieben: ${storyCount} Themen aus ${articleCount} Artikeln.`,
    );
  } catch (caught) {
    status = 'failed';
    error = caught instanceof Error ? caught.message : String(caught);
    warnings.push(
      'Bestehende data/feed.json wurde unverändert gelassen.',
    );
    console.error(`[run] Kritischer Fehler: ${error}`);
  }

  await finish();

  if (status === 'failed') {
    process.exitCode = 1;
  }
}

main().catch((caught) => {
  console.error(
    `[run] Unerwarteter Fehler: ${
      caught instanceof Error ? caught.stack ?? caught.message : String(caught)
    }`,
  );
  process.exitCode = 1;
});
