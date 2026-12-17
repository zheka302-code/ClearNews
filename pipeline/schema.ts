import { z } from 'zod';

export const BiasSchema = z.enum([
  'left',
  'center_left',
  'center',
  'center_right',
  'right',
]);

export const FactualitySchema = z.enum(['high', 'medium', 'low']);

export const BlindspotTypeSchema = z.enum([
  'left_blindspot',
  'right_blindspot',
  'none',
]);

export const AuditStatusSchema = z.enum([
  'success',
  'partial',
  'failed',
  'skipped',
]);

const IsoDateTimeSchema = z.iso.datetime({ offset: true });

export const SourceConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rssUrl: z.url(),
  bias: BiasSchema,
  biasScore: z.number().int().min(-2).max(2),
  ownership: z.string().min(1),
  factuality: FactualitySchema,
  propagandaWarnings: z.array(z.string()).optional(),
});

export const FailedFeedSchema = z.object({
  sourceId: z.string().min(1),
  sourceName: z.string().min(1),
  url: z.url(),
  error: z.string().min(1),
});

export const RawArticleSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{16}$/),
  title: z.string().min(1),
  url: z.url(),
  sourceId: z.string().min(1),
  sourceName: z.string().min(1),
  publishedAt: IsoDateTimeSchema,
  summary: z.string(),
  fetchedAt: IsoDateTimeSchema,
});

export const ArticlePerspectiveSchema = z.object({
  sourceId: z.string().min(1),
  sourceName: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  publishedAt: IsoDateTimeSchema,
  bias: BiasSchema,
  biasScore: z.number().int().min(-2).max(2),
  ownership: z.string().min(1),
  factuality: FactualitySchema,
  keyFacts: z.array(z.string().min(1)).min(1).max(6),
  omittedContext: z.string(),
  framingNote: z.string(),
});

export const StoryClusterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  articleCount: z.number().int().nonnegative(),
  sourceCount: z.number().int().min(2),
  leftPercent: z.number().int().min(0).max(100),
  centerPercent: z.number().int().min(0).max(100),
  rightPercent: z.number().int().min(0).max(100),
  blindspotType: BlindspotTypeSchema,
  latestPublishedAt: IsoDateTimeSchema,
  articles: z.array(ArticlePerspectiveSchema).min(2),
});

export const FeedOutputSchema = z.object({
  version: z.literal(1),
  generatedAt: IsoDateTimeSchema,
  storyCount: z.number().int().nonnegative(),
  stories: z.array(StoryClusterSchema).max(20),
});

export const AuditLogSchema = z.object({
  version: z.literal(1),
  runId: z.string().min(1),
  startedAt: IsoDateTimeSchema,
  finishedAt: IsoDateTimeSchema,
  durationMs: z.number().int().nonnegative(),
  status: AuditStatusSchema,
  model: z.string().min(1),
  feedWritten: z.boolean(),
  articleCount: z.number().int().nonnegative(),
  storyCount: z.number().int().nonnegative(),
  failedFeeds: z.array(FailedFeedSchema),
  warnings: z.array(z.string()),
  error: z.string().nullable(),
});

export type Bias = z.infer<typeof BiasSchema>;
export type Factuality = z.infer<typeof FactualitySchema>;
export type BlindspotType = z.infer<typeof BlindspotTypeSchema>;
export type AuditStatus = z.infer<typeof AuditStatusSchema>;
export type SourceConfig = z.infer<typeof SourceConfigSchema>;
export type FailedFeed = z.infer<typeof FailedFeedSchema>;
export type RawArticle = z.infer<typeof RawArticleSchema>;
export type ArticlePerspective = z.infer<typeof ArticlePerspectiveSchema>;
export type StoryCluster = z.infer<typeof StoryClusterSchema>;
export type FeedOutput = z.infer<typeof FeedOutputSchema>;
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const MAX_STORIES = 20;
export const MAX_ARTICLE_AGE_HOURS = 36;
export const MIN_CLUSTER_SOURCES = 2;
