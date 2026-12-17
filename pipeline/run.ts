import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AuditLogSchema,
  FeedOutputSchema,
  SourceConfigSchema,
} from './schema.ts';
import type {
  AuditLog,
  AuditStatus,
  FailedFeed,
  FeedOutput,
  RawArticle,
  SourceConfig,
} from './schema.ts';
import { fetchAllFeeds, loadSources } from './fetch-rss.ts';
import { analyzeArticles, DEFAULT_GEMINI_MODEL } from './analyze.ts';

const MODEL = 'gemini-3.5-flash-lite';
const MAX_GEMINI_ARTICLES = 100;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const FEED_PATH = path.join(DATA_DIR, 'feed.json');
const AUDIT_PATH = path.join(DATA_DIR, 'audit.json');

async function writeJson(filePath: string, value: unknown): Promise<void> {
  const content = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(filePath, content, { encoding: 'utf8' });
}

function* fallingModels(
  primaryModel: string,
): Generator<string> {
  yield primaryModel;
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  if (fallback && fallback !== primaryModel) {
    yield fallback;
  }
  const codeFallback = 'gemini-3.1-flash-lite';
  if (codeFallback !== primaryModel && codeFallback !== fallback) {
    yield codeFallback;
  }
}

interface TryModelInput {
  model: string;
  articles: RawArticle[];
  sources: SourceConfig[];
  apiKey: string;
}

async function tryWithModel(
  input: TryModelInput,
): Promise<{ result: Awaited<ReturnType<typeof analyzeArticles>>; modelUsed: string } | null> {
  try {
    const result = await analyzeArticles({
      articles: input.articles,
      sources: input.sources,
      apiKey: input.apiKey,
      model: input.model,
    });
    return { result, modelUsed: input.model };
  } catch (caught) {
    const err = caught instanceof Error ? caught.message : String(caught);
    console.warn(
      `[run] Modell ${input.model} schlug nach Retries fehl: ${err.slice(
        0,
        Math.min(200, err.length),
      )}`,
    );
    return null;
  }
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
  let modelUsed = MODEL;
  let lastError: string | null = null;

  const finish = async (): Promise<void> => {
    const finishedAt = new Date();
    const audit: AuditLog = AuditLogSchema.parse({
      version: 1,
      runId,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
      status,
      model: modelUsed,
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

    // Log individual failed feeds
    if (failedFeeds.length > 0) {
      for (const feed of failedFeeds) {
        console.warn(
          `[run] Feed fehlgeschlagen: ${feed.sourceName} (${feed.sourceId}) - ${feed.error}`,
        );
      }
      status = 'partial';
      warnings.push(
        `${failedFeeds.length} von ${sources.length} Feeds konnten nicht geladen werden.`,
      );
    }

    const limitedArticles = fetchResult.articles.slice(0, MAX_GEMINI_ARTICLES);

    console.log(
      `[run] ${articleCount} eindeutige Artikel, ${failedFeeds.length} ausgefallene Feeds.`,
    );

    if (articleCount === 0) {
      throw new Error('Keine aktuellen Artikel innerhalb der letzten 36 Stunden gefunden.');
    }

    const models = fallingModels(MODEL);
    let analyzeResult: Awaited<ReturnType<typeof analyzeArticles>> | null = null;

    for (const model of models) {
      console.log(`[run] Versuche mit Modell ${model}...`);
      const attempt = tryWithModel({
        model,
        articles: limitedArticles,
        sources,
        apiKey,
      });
      const attemptResult = await attempt;
      if (attemptResult?.result !== undefined) {
        analyzeResult = attemptResult.result;
        modelUsed = attemptResult.modelUsed;
        console.log(
          `[run] Modell ${model} erfolgreich nach Retries.`,
        );
        break;
      }
      if (attemptResult?.modelUsed !== undefined) {
        lastError = attemptResult.modelUsed;
      }
    }

    if (analyzeResult === null) {
      throw new Error(
        `Alle Modelle (${[...fallingModels(MODEL)].join(', ')}) schlugen nach Retries fehl.`,
      );
    }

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