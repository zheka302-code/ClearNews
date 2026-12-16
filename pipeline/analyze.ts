import { createHash } from 'node:crypto';

import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';

import {
  MAX_STORIES,
  MIN_CLUSTER_SOURCES,
  StoryClusterSchema,
} from './schema.ts';
import type { Schema } from '@google/genai';
import type {
  ArticlePerspective,
  BlindspotType,
  RawArticle,
  SourceConfig,
  StoryCluster,
} from './schema.ts';

const AI_ARTICLE_ANALYSIS = z.object({
  articleId: z.string().min(1),
  keyFacts: z.array(z.string().min(1)).min(1),
  omittedContext: z.string(),
  framingNote: z.string(),
});

const AI_CLUSTER = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  articles: z.array(AI_ARTICLE_ANALYSIS).min(MIN_CLUSTER_SOURCES),
});

const AI_RESPONSE = z.object({
  clusters: z.array(AI_CLUSTER).max(MAX_STORIES),
});

type AiResponse = z.infer<typeof AI_RESPONSE>;

const SYSTEM_INSTRUCTION = [
  'Du bist eine neutrale, streng faktenorientierte Nachrichten-Clustering-Engine.',
  'Gruppiere ausschließlich Artikel, die dasselbe konkrete Ereignis bzw. dieselbe Nachrichtengeschichte behandeln.',
  'Ein Cluster ist nur gültig, wenn er Artikel aus mindestens zwei unterschiedlichen Quellen (sourceId) enthält.',
  'Erfinde niemals Fakten, Zitate, Zahlen oder Zusammenhänge. Nutze ausschließlich Informationen aus den gelieferten Artikeln.',
  'Bilde höchstens 20 Themen-Cluster und lasse Artikel weg, die sich keinem Cluster zuordnen lassen.',
  'Formuliere für jedes Cluster einen neutralen Titel und eine Zusammenfassung aus exakt drei Sätzen.',
  'Für jeden Artikel im Cluster: keyFacts enthält 2 bis 5 überprüfbare Fakten, die der Artikel tatsächlich nennt.',
  'omittedContext beschreibt, welcher für das Verständnis relevante Kontext im jeweiligen Artikel fehlt oder nur unzureichend erklärt wird.',
  'framingNote beschreibt neutral, wie die jeweilige Quelle das Thema sprachlich oder inhaltlich rahmt.',
  'Verwende ausschließlich articleId-Werte aus der Eingabe. Gib reines JSON gemäß Schema zurück.',
].join(' ');

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    clusters: {
      type: Type.ARRAY,
      description:
        'Themen-Cluster mit mindestens zwei unterschiedlichen Quellen.',
      maxItems: String(MAX_STORIES),
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Neutraler, prägnanter Titel des Themas.',
          },
          summary: {
            type: Type.STRING,
            description:
              'Neutrale Zusammenfassung aus exakt drei Sätzen ohne Wertung.',
          },
          articles: {
            type: Type.ARRAY,
            description: 'Artikel des Clusters mit individueller Analyse.',
            minItems: String(MIN_CLUSTER_SOURCES),
            items: {
              type: Type.OBJECT,
              properties: {
                articleId: {
                  type: Type.STRING,
                  description: 'Exakte id eines Eingabe-Artikels.',
                },
                keyFacts: {
                  type: Type.ARRAY,
                  description: '2 bis 5 überprüfbare Fakten aus dem Artikel.',
                  items: { type: Type.STRING },
                },
                omittedContext: {
                  type: Type.STRING,
                  description: 'Fehlender oder unzureichender Kontext.',
                },
                framingNote: {
                  type: Type.STRING,
                  description: 'Neutrale Beschreibung des Framings.',
                },
              },
              required: [
                'articleId',
                'keyFacts',
                'omittedContext',
                'framingNote',
              ],
              propertyOrdering: [
                'articleId',
                'keyFacts',
                'omittedContext',
                'framingNote',
              ],
            },
          },
        },
        required: ['title', 'summary', 'articles'],
        propertyOrdering: ['title', 'summary', 'articles'],
      },
    },
  },
  required: ['clusters'],
  propertyOrdering: ['clusters'],
};

export interface Spectrum {
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
}

export function computeSpectrum(
  articles: Array<{ biasScore: number }>,
): Spectrum {
  const counts = [0, 0, 0];
  for (const article of articles) {
    if (article.biasScore < 0) {
      counts[0] += 1;
    } else if (article.biasScore === 0) {
      counts[1] += 1;
    } else {
      counts[2] += 1;
    }
  }

  const total = articles.length;
  if (total === 0) {
    return { leftPercent: 0, centerPercent: 0, rightPercent: 0 };
  }

  const exact = counts.map((count) => (count / total) * 100);
  const rounded = exact.map((value) => Math.floor(value));
  let remainder = 100 - rounded.reduce((sum, value) => sum + value, 0);

  const order = exact
    .map((value, index) => ({
      index,
      fraction: value - Math.floor(value),
    }))
    .sort((a, b) =>
      b.fraction === a.fraction
        ? a.index - b.index
        : b.fraction - a.fraction,
    );

  for (let step = 0; step < remainder; step += 1) {
    const target = order[step % order.length];
    if (target) {
      rounded[target.index] += 1;
    }
  }

  return {
    leftPercent: rounded[0] ?? 0,
    centerPercent: rounded[1] ?? 0,
    rightPercent: rounded[2] ?? 0,
  };
}

export function computeBlindspotType(
  articles: Array<{ sourceId: string }>,
  spectrum: Spectrum,
): BlindspotType {
  const distinctSources = new Set(articles.map((article) => article.sourceId));
  if (distinctSources.size < 3) {
    return 'none';
  }
  if (spectrum.leftPercent === 0 && spectrum.rightPercent > 0) {
    return 'left_blindspot';
  }
  if (spectrum.rightPercent === 0 && spectrum.leftPercent > 0) {
    return 'right_blindspot';
  }
  return 'none';
}

function buildPrompt(articles: RawArticle[]): string {
  const payload = articles.map((article) => ({
    articleId: article.id,
    title: article.title,
    sourceId: article.sourceId,
    sourceName: article.sourceName,
    publishedAt: article.publishedAt,
    summary: article.summary,
  }));

  return [
    'Hier sind die aktuellen Artikel als JSON:',
    JSON.stringify(payload),
    '',
    'Bilde die Themen-Cluster gemäß Systemanweisung und Antwortschema.',
  ].join('\n');
}

function storyId(title: string, articles: ArticlePerspective[]): string {
  const basis = [
    title,
    ...articles
      .map((article) => article.url)
      .sort((a, b) => a.localeCompare(b)),
  ].join('|');
  return `story_${createHash('sha256').update(basis).digest('hex').slice(0, 12)}`;
}

export interface AnalyzeInput {
  articles: RawArticle[];
  sources: SourceConfig[];
  apiKey: string;
  model: string;
}

export interface AnalyzeResult {
  stories: StoryCluster[];
}

export async function analyzeArticles(
  input: AnalyzeInput,
): Promise<AnalyzeResult> {
  const { articles, sources, apiKey, model } = input;

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: buildPrompt(articles),
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2,
      maxOutputTokens: 32768,
    },
  });

  const text = response.text;
  if (!text || text.trim().length === 0) {
    throw new Error('Gemini lieferte keine Antwort.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `Gemini-Antwort ist kein gültiges JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const aiResult: AiResponse = AI_RESPONSE.parse(parsedJson);

  const articleById = new Map(articles.map((article) => [article.id, article]));
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const usedArticleIds = new Set<string>();
  const stories: StoryCluster[] = [];

  for (const cluster of aiResult.clusters) {
    if (stories.length >= MAX_STORIES) {
      break;
    }

    const perspectives: ArticlePerspective[] = [];
    const seenInCluster = new Set<string>();
    const clusterArticleIds: string[] = [];

    for (const analysis of cluster.articles) {
      if (
        seenInCluster.has(analysis.articleId) ||
        usedArticleIds.has(analysis.articleId)
      ) {
        continue;
      }

      const article = articleById.get(analysis.articleId);
      if (!article) {
        continue;
      }

      const source = sourceById.get(article.sourceId);
      if (!source) {
        continue;
      }

      seenInCluster.add(analysis.articleId);
      clusterArticleIds.push(analysis.articleId);
      perspectives.push({
        sourceId: source.id,
        sourceName: source.name,
        title: article.title,
        url: article.url,
        publishedAt: article.publishedAt,
        bias: source.bias,
        biasScore: source.biasScore,
        ownership: source.ownership,
        factuality: source.factuality,
        keyFacts: analysis.keyFacts
          .map((fact) => fact.trim())
          .filter((fact) => fact.length > 0)
          .slice(0, 6),
        omittedContext: analysis.omittedContext.trim(),
        framingNote: analysis.framingNote.trim(),
      });
    }

    const distinctSources = new Set(
      perspectives.map((perspective) => perspective.sourceId),
    );

    if (
      perspectives.length < MIN_CLUSTER_SOURCES ||
      distinctSources.size < MIN_CLUSTER_SOURCES
    ) {
      continue;
    }

    const spectrum = computeSpectrum(perspectives);
    const blindspotType = computeBlindspotType(perspectives, spectrum);
    const latestPublishedAt = perspectives
      .map((perspective) => perspective.publishedAt)
      .sort((a, b) => b.localeCompare(a))[0];

    if (!latestPublishedAt) {
      continue;
    }

    const story = StoryClusterSchema.parse({
      id: storyId(cluster.title, perspectives),
      title: cluster.title.trim(),
      summary: cluster.summary.trim(),
      articleCount: perspectives.length,
      sourceCount: distinctSources.size,
      leftPercent: spectrum.leftPercent,
      centerPercent: spectrum.centerPercent,
      rightPercent: spectrum.rightPercent,
      blindspotType,
      latestPublishedAt,
      articles: perspectives,
    });

    for (const articleId of clusterArticleIds) {
      usedArticleIds.add(articleId);
    }

    stories.push(story);
  }

  return { stories };
}
