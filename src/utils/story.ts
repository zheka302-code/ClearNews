import type {
  ArticlePerspective,
  AuditStatus,
  Bias,
  BlindspotType,
  Factuality,
  SourceConfig,
  StoryCluster,
} from '@/schemas/news';

export const STORY_CATEGORIES = [
  'Alle',
  'Politik',
  'Wirtschaft',
  'International',
  'Gesellschaft',
  'Wissenschaft',
] as const;

export type StoryCategoryFilter = (typeof STORY_CATEGORIES)[number];
export type StoryCategory = Exclude<StoryCategoryFilter, 'Alle'>;

const CATEGORY_ORDER: Exclude<StoryCategory, 'Gesellschaft'>[] = [
  'International',
  'Wirtschaft',
  'Wissenschaft',
  'Politik',
];

const CATEGORY_KEYWORDS: Record<StoryCategory, readonly string[]> = {
  International: [
    'eu-',
    'eu ',
    'europa',
    'gipfel',
    'migration',
    'ausland',
    'international',
    'nato',
    'uno',
    'usa',
    'china',
    'ukraine',
    'nahost',
  ],
  Wirtschaft: [
    'wirtschaft',
    'tarif',
    'unternehmen',
    'konzern',
    'börse',
    'finanz',
    'handel',
    'mittelstand',
    'arbeitgeber',
    'gewerkschaft',
    'konjunktur',
    'inflation',
  ],
  Wissenschaft: [
    'forschung',
    'forscher',
    'studie',
    'wissenschaft',
    'technik',
    'technologie',
    'medizin',
    'gesundheit',
    'klimaforschung',
  ],
  Politik: [
    'bundestag',
    'regierung',
    'minister',
    'partei',
    'wahl',
    'gesetz',
    'politik',
    'kanzler',
    'koalition',
    'opposition',
  ],
  Gesellschaft: [],
};

const BIAS_LABELS: Record<Bias, string> = {
  left: 'Links',
  center_left: 'Mitte-Links',
  center: 'Mitte',
  center_right: 'Mitte-Rechts',
  right: 'Rechts',
};

const FACTUALITY_LABELS: Record<Factuality, string> = {
  high: 'Hohe Faktentreue',
  medium: 'Mittlere Faktentreue',
  low: 'Niedrige Faktentreue',
};

const AUDIT_STATUS_LABELS: Record<AuditStatus, string> = {
  success: 'Erfolgreich',
  partial: 'Teilweise erfolgreich',
  failed: 'Fehlgeschlagen',
  skipped: 'Übersprungen',
};

export function getStoryCategory(story: StoryCluster): StoryCategory {
  const haystack = `${story.title} ${story.summary}`.toLowerCase();
  for (const category of CATEGORY_ORDER) {
    if (CATEGORY_KEYWORDS[category].some((keyword) => haystack.includes(keyword))) {
      return category;
    }
  }
  return 'Gesellschaft';
}

export function getBlindspotLabel(type: BlindspotType): string | null {
  if (type === 'left_blindspot') {
    return 'Blindspot Links';
  }
  if (type === 'right_blindspot') {
    return 'Blindspot Rechts';
  }
  return null;
}

export function formatBiasTag(bias: Bias, biasScore: number): string {
  const score = biasScore > 0 ? `+${biasScore}` : `${biasScore}`;
  return `${BIAS_LABELS[bias]} ${score}`;
}

export function formatFactuality(factuality: Factuality): string {
  return FACTUALITY_LABELS[factuality];
}

export function getAuditStatusLabel(status: AuditStatus): string {
  return AUDIT_STATUS_LABELS[status];
}

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) {
    return 'unbekannt';
  }
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) {
    return 'gerade eben';
  }
  if (minutes < 60) {
    return `vor ${minutes} Min.`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `vor ${hours} Std.`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return 'vor 1 Tag';
  }
  return `vor ${days} Tagen`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${durationMs} ms`;
  }
  return `${(durationMs / 1000).toFixed(1)} s`;
}

export function sortArticlesByBias(articles: ArticlePerspective[]): ArticlePerspective[] {
  return [...articles].sort(
    (a, b) => a.biasScore - b.biasScore || a.sourceName.localeCompare(b.sourceName, 'de')
  );
}

export function sortSourcesByBias(sources: SourceConfig[]): SourceConfig[] {
  return [...sources].sort(
    (a, b) => a.biasScore - b.biasScore || a.name.localeCompare(b.name, 'de')
  );
}

export type CollectedKeyFact = {
  text: string;
  sourceName: string;
};

export function collectKeyFacts(story: StoryCluster, limit = 8): CollectedKeyFact[] {
  const seen = new Set<string>();
  const facts: CollectedKeyFact[] = [];
  for (const article of story.articles) {
    for (const fact of article.keyFacts) {
      const normalized = fact.trim().toLowerCase();
      if (normalized.length === 0 || seen.has(normalized)) {
        continue;
      }
      seen.add(normalized);
      facts.push({ text: fact, sourceName: article.sourceName });
      if (facts.length >= limit) {
        return facts;
      }
    }
  }
  return facts;
}

export type CollectedOmittedContext = {
  sourceName: string;
  bias: Bias;
  biasScore: number;
  context: string;
};

export function collectOmittedContexts(story: StoryCluster): CollectedOmittedContext[] {
  const seen = new Set<string>();
  const contexts: CollectedOmittedContext[] = [];
  for (const article of story.articles) {
    const normalized = article.omittedContext.trim().toLowerCase();
    if (normalized.length === 0 || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    contexts.push({
      sourceName: article.sourceName,
      bias: article.bias,
      biasScore: article.biasScore,
      context: article.omittedContext,
    });
  }
  return contexts;
}
